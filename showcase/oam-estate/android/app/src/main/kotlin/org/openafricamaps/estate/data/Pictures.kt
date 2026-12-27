package org.openafricamaps.estate.data

import android.content.ContentResolver
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.net.Uri
import androidx.exifinterface.media.ExifInterface
import java.io.ByteArrayOutputStream
import java.io.IOException
import kotlin.math.max
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/**
 * Réduit une photo avant de l'envoyer : 4 Mo de l'appareil deviennent environ
 * 300 Ko, sans la position GPS cachée dedans. Le serveur la refait de toute façon.
 */
suspend fun shrink(resolver: ContentResolver, photo: Uri, side: Int = 1600): ByteArray = withContext(Dispatchers.IO) {
    fun open() = resolver.openInputStream(photo) ?: throw IOException("Photo illisible")
    val size = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    open().use { BitmapFactory.decodeStream(it, null, size) }
    if (size.outWidth <= 0) throw IOException("Ce fichier n'est pas une photo")

    // Lire une version déjà réduite évite de remplir la mémoire d'un petit téléphone.
    var sample = 1
    while (max(size.outWidth, size.outHeight) / (sample * 2) >= side) sample *= 2
    val read = open().use { BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = sample }) } ?: throw IOException("Photo illisible")

    val turn = open().use { ExifInterface(it).rotationDegrees }
    val scale = (side.toFloat() / max(read.width, read.height)).coerceAtMost(1f)
    val matrix = Matrix().apply {
        postScale(scale, scale)
        postRotate(turn.toFloat())
    }
    val drawn = Bitmap.createBitmap(read, 0, 0, read.width, read.height, matrix, true)
    ByteArrayOutputStream().also { drawn.compress(Bitmap.CompressFormat.JPEG, 82, it) }.toByteArray()
}
