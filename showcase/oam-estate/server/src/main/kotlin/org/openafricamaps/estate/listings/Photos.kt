package org.openafricamaps.estate.listings

import io.ktor.http.HttpStatusCode
import java.awt.Color
import java.awt.RenderingHints
import java.awt.geom.AffineTransform
import java.awt.image.AffineTransformOp
import java.awt.image.BufferedImage
import java.io.ByteArrayInputStream
import java.io.File
import java.io.IOException
import javax.imageio.IIOImage
import javax.imageio.ImageIO
import javax.imageio.ImageWriteParam
import kotlin.math.max
import kotlin.math.roundToInt
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import kotlinx.coroutines.withContext
import org.openafricamaps.estate.core.Refusal
import org.openafricamaps.estate.core.randomToken

/**
 * Les photos sont toujours redessinées, jamais gardées telles quelles : cela retire
 * la position GPS que les téléphones y cachent, et tout ce qui n'est pas une image.
 */
class Photos(private val folder: File) {
    class Saved(val key: String, val width: Int, val height: Int)

    // Une grande photo demande 100 Mo ouverte : pas plus de deux à la fois.
    private val memory = Semaphore(2)

    init {
        folder.mkdirs()
    }

    suspend fun save(bytes: ByteArray): Saved = memory.withPermit {
        withContext(Dispatchers.IO) {
            val image = upright(read(bytes), orientation(bytes))
            val key = randomToken(18)
            val large = scaled(image, LARGE)
            write(large, File(folder, "$key.jpg"), 0.82f)
            write(scaled(large, SMALL), File(folder, "$key-s.jpg"), 0.78f)
            Saved(key, large.width, large.height)
        }
    }

    fun file(name: String): File? = NAME.matchEntire(name)?.let { File(folder, name) }?.takeIf { it.isFile }

    suspend fun delete(keys: Collection<String>) = withContext(Dispatchers.IO) {
        keys.forEach { key ->
            File(folder, "$key.jpg").delete()
            File(folder, "$key-s.jpg").delete()
        }
    }

    private fun read(bytes: ByteArray): BufferedImage {
        val stream = ImageIO.createImageInputStream(ByteArrayInputStream(bytes))
        val reader = ImageIO.getImageReaders(stream).asSequence().firstOrNull { it.formatName.lowercase() in setOf("jpeg", "jpg", "png") }
            ?: refuse("Envoyez une photo JPEG ou PNG.")
        try {
            reader.input = stream
            // Lu dans l'en-tête, avant de réserver la mémoire : une image piégée peut annoncer 60 000 pixels de côté.
            if (reader.getWidth(0).toLong() * reader.getHeight(0) > MAX_PIXELS) refuse("Cette photo est trop grande.")
            return reader.read(0)
        } catch (error: IOException) {
            refuse("Cette photo est abîmée.")
        } finally {
            reader.dispose()
        }
    }

    private fun scaled(image: BufferedImage, side: Int): BufferedImage {
        val ratio = minOf(1.0, side.toDouble() / max(image.width, image.height))
        var current = image
        val width = max(1, (image.width * ratio).roundToInt())
        val height = max(1, (image.height * ratio).roundToInt())
        // Par moitiés : une seule grande réduction laisserait des points parasites.
        while (current.width / 2 >= width) current = draw(current, current.width / 2, max(height, current.height / 2))
        return draw(current, width, height)
    }

    private fun draw(image: BufferedImage, width: Int, height: Int) =
        BufferedImage(width, height, BufferedImage.TYPE_INT_RGB).also { target ->
            target.createGraphics().apply {
                setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR)
                drawImage(image, 0, 0, width, height, Color.WHITE, null)
                dispose()
            }
        }

    private fun write(image: BufferedImage, file: File, quality: Float) {
        val writer = ImageIO.getImageWritersByFormatName("jpeg").next()
        ImageIO.createImageOutputStream(file).use { out ->
            writer.output = out
            val settings = writer.defaultWriteParam.apply {
                compressionMode = ImageWriteParam.MODE_EXPLICIT
                compressionQuality = quality
                progressiveMode = ImageWriteParam.MODE_DEFAULT
            }
            writer.write(null, IIOImage(image, null, null), settings)
        }
        writer.dispose()
    }

    private fun refuse(message: String): Nothing = throw Refusal(HttpStatusCode.UnprocessableEntity, "BAD_PHOTO", message)

    companion object {
        const val MAX_BYTES = 12L * 1024 * 1024
        private const val MAX_PIXELS = 50_000_000L
        private const val LARGE = 1600
        private const val SMALL = 480
        private val NAME = Regex("[A-Za-z0-9_-]{24}(-s)?\\.jpg")

        /** Un téléphone tenu debout enregistre souvent une image couchée, et le note dans l'EXIF. */
        internal fun orientation(bytes: ByteArray): Int {
            fun byte(at: Int) = bytes.getOrElse(at) { 0 }.toInt() and 0xFF
            if (byte(0) != 0xFF || byte(1) != 0xD8) return 1
            var at = 2
            while (at + 4 < bytes.size && byte(at) == 0xFF) {
                val marker = byte(at + 1)
                val length = byte(at + 2) * 256 + byte(at + 3)
                if (marker == 0xDA || length < 2) return 1
                if (marker == 0xE1 && String(bytes, at + 4, minOf(4, bytes.size - at - 4), Charsets.US_ASCII) == "Exif") {
                    val start = at + 10
                    val little = byte(start) == 0x49
                    fun short(where: Int) = if (little) byte(where) + byte(where + 1) * 256 else byte(where) * 256 + byte(where + 1)
                    fun int(where: Int) = if (little) short(where) + short(where + 2) * 65536 else short(where) * 65536 + short(where + 2)
                    val table = start + int(start + 4)
                    if (table < start || table >= bytes.size) return 1
                    repeat(short(table).coerceAtMost(200)) { index ->
                        val entry = table + 2 + index * 12
                        if (short(entry) == 0x0112) return short(entry + 8).takeIf { it in 1..8 } ?: 1
                    }
                    return 1
                }
                at += 2 + length
            }
            return 1
        }

        internal fun upright(image: BufferedImage, orientation: Int): BufferedImage {
            if (orientation == 1) return image
            val w = image.width.toDouble()
            val h = image.height.toDouble()
            val move = when (orientation) {
                2 -> AffineTransform(-1.0, 0.0, 0.0, 1.0, w, 0.0)
                3 -> AffineTransform(-1.0, 0.0, 0.0, -1.0, w, h)
                4 -> AffineTransform(1.0, 0.0, 0.0, -1.0, 0.0, h)
                5 -> AffineTransform(0.0, 1.0, 1.0, 0.0, 0.0, 0.0)
                6 -> AffineTransform(0.0, 1.0, -1.0, 0.0, h, 0.0)
                7 -> AffineTransform(0.0, -1.0, -1.0, 0.0, h, w)
                else -> AffineTransform(0.0, -1.0, 1.0, 0.0, 0.0, w)
            }
            val turned = orientation >= 5
            val target = BufferedImage(if (turned) image.height else image.width, if (turned) image.width else image.height, BufferedImage.TYPE_INT_RGB)
            val source = if (image.type == BufferedImage.TYPE_INT_RGB) image else BufferedImage(image.width, image.height, BufferedImage.TYPE_INT_RGB)
                .also { it.createGraphics().apply { drawImage(image, 0, 0, Color.WHITE, null); dispose() } }
            return AffineTransformOp(move, AffineTransformOp.TYPE_NEAREST_NEIGHBOR).filter(source, target)
        }
    }
}
