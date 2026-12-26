package io.github.openafricamaps.android

import io.github.openafricamaps.OamClient
import io.github.openafricamaps.OfflinePack
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.net.HttpURLConnection.HTTP_NOT_FOUND
import java.net.HttpURLConnection.HTTP_PARTIAL
import java.net.URLEncoder
import java.security.MessageDigest
import java.util.Collections
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit
import kotlin.coroutines.cancellation.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response

/**
 * The server did not give the pack that was announced. What was received is
 * kept when it can be: calling `download()` again goes on from there.
 */
public class OfflineDownloadException(message: String) : IOException(message)

/**
 * Downloads offline packs and finds the ones already on the device.
 *
 * ```kotlin
 * val maps = OfflineMaps(oam, context.noBackupFilesDir)
 * val pack = oam.offlinePacks().data.first()
 * val area = maps.download(pack, lang = "fr") { done -> progress = done }
 * val style = area.style() // for OamMap(style = …)
 * area.search("pharmacie", near = position)
 * ```
 *
 * The `suspend` methods can be called from the main thread.
 *
 * @param directory everything goes to `openafricamaps/` inside it.
 * @param httpClient yours, to share its connections or interceptors.
 */
public class OfflineMaps(
    private val client: OamClient,
    directory: File,
    httpClient: OkHttpClient = OkHttpClient(),
) {
    private val root = File(directory, "openafricamaps").absoluteFile
    private val packs = File(root, "packs")
    private val downloads = File(root, "downloads")
    private val fonts = File(root, "fonts")

    // The timeout is for each step: a whole pack may take minutes.
    private val http = httpClient.newBuilder()
        .callTimeout(0, TimeUnit.MILLISECONDS)
        .connectTimeout(client.timeout)
        .readTimeout(client.timeout)
        .build()

    /**
     * Downloads [pack], or replaces the version on the device. The previous
     * version keeps working until the new one is complete.
     *
     * The first download also brings the letters of the map, about 3 MB, which
     * the other packs share. Cancel the coroutine to stop; what was received is
     * kept, and the next call goes on from there.
     *
     * @param themes the ones [OfflineArea.style] will be asked for.
     * @param lang language of the names on the map.
     * @param onProgress from 0 to 1, in the context of the caller.
     * @throws OfflineDownloadException when the server refuses or gives another file.
     * @throws IOException when the network or the storage fails.
     */
    public suspend fun download(
        pack: OfflinePack,
        themes: Collection<OamMapTheme> = listOf(OamMapTheme.LIGHT, OamMapTheme.DARK),
        lang: String? = null,
        onProgress: (Double) -> Unit = {},
    ): OfflineArea {
        val target = folder(packs, pack.id)
        check(running.add(target.path)) { "\"${pack.id}\" is already being downloaded." }
        try {
            return coroutineScope {
                val steps = Channel<Double>(Channel.CONFLATED)
                launch { for (step in steps) onProgress(step) }
                try {
                    withContext(Dispatchers.IO) { install(pack, themes, lang, target) { steps.trySend(it) } }
                } finally {
                    steps.close()
                }
            }
        } finally {
            running.remove(target.path)
        }
    }

    /** Areas ready to use on this device. */
    public suspend fun installed(): List<OfflineArea> = withContext(Dispatchers.IO) {
        packs.listFiles().orEmpty().sorted().mapNotNull { folder ->
            val file = File(folder, "pack.json")
            if (file.exists()) {
                OfflineArea(json.decodeFromString(OfflinePack.serializer(), file.readText()), folder, fonts)
            } else {
                null
            }
        }
    }

    /** Removes the pack from the device. Close its area first if it was searched. */
    public suspend fun delete(id: String) {
        val folders = listOf(folder(packs, id), folder(downloads, id))
        withContext(Dispatchers.IO) { folders.forEach(::remove) }
    }

    private suspend fun install(
        pack: OfflinePack,
        themes: Collection<OamMapTheme>,
        lang: String?,
        target: File,
        onProgress: (Double) -> Unit,
    ): OfflineArea {
        val work = folder(downloads, pack.id)
        create(work)
        val search = pack.search
        val total = pack.sizeBytes + (search?.sizeBytes ?: 0)
        fun progress(bytes: Long) = onProgress(if (total > 0) (bytes.toDouble() / total).coerceAtMost(1.0) else 1.0)

        val map = file(client.offlinePackDownloadUrl(pack.id), work, "pmtiles", pack.sha256, ::progress)
        progress(pack.sizeBytes)
        val database = search?.let {
            file(client.offlinePackSearchUrl(pack.id), work, "sqlite", it.sha256) { bytes ->
                progress(pack.sizeBytes + bytes)
            }
        }
        progress(total)

        val ready = File(work, "ready")
        remove(ready)
        create(ready)
        for (theme in themes) style(theme, lang, ready)
        rename(map, File(ready, "map.pmtiles"))
        if (database != null) rename(database, File(ready, "search.sqlite"))
        File(ready, "pack.json").writeText(json.encodeToString(OfflinePack.serializer(), pack))

        create(packs)
        // Set aside, not deleted: the area is missing for as short as can be.
        val previous = File(work, "previous")
        remove(previous)
        if (target.exists()) rename(target, previous)
        rename(ready, target)
        remove(work)
        return OfflineArea(pack, target, fonts)
    }

    /** Goes on from what an earlier attempt left, then checks the fingerprint. */
    private suspend fun file(url: String, folder: File, type: String, sha256: String, onBytes: (Long) -> Unit): File {
        require(sha256.matches(fingerprint)) { "Not a SHA-256 fingerprint: $sha256" }
        val file = File(folder, "$sha256.$type")
        repeat(2) {
            val kept = file.length()
            request(url, if (kept > 0) "bytes=$kept-" else null) { response ->
                // Nothing after what is there: it is complete, or not the right file.
                if (response.code == HTTP_RANGE_NOT_SATISFIABLE) return@request
                response.expectOk()
                val append = response.code == HTTP_PARTIAL
                var received = if (append) kept else 0
                FileOutputStream(file, append).use { output ->
                    val input = response.body.byteStream()
                    val buffer = ByteArray(BUFFER_BYTES)
                    while (true) {
                        val count = input.read(buffer)
                        if (count < 0) break
                        output.write(buffer, 0, count)
                        received += count
                        onBytes(received)
                    }
                }
            }
            if (file.exists() && fingerprintOf(file).equals(sha256, ignoreCase = true)) return file
            // Damaged, or the pack was rebuilt meanwhile: once more from the start.
            remove(file)
        }
        throw OfflineDownloadException(
            "The file received is not the one announced. Read the list of packs again.",
        )
    }

    private suspend fun style(theme: OamMapTheme, lang: String?, folder: File) {
        val body = bytes(client.styleUrl(theme.styleId, lang))
        File(folder, "style-${theme.styleId}.json").writeBytes(body)
        val style = json.parseToJsonElement(body.decodeToString()).jsonObject
        style.text("sprite")?.let { sprite ->
            for (end in listOf(".json", ".png", "@2x.json", "@2x.png")) {
                File(folder, "sprite-${theme.styleId}$end").writeBytes(bytes(sprite + end))
            }
        }
        style.text("glyphs")?.let { letters(it, fontsOf(style["layers"])) }
    }

    /**
     * The map engine leaves out every name of a tile when it cannot read one of
     * these files, so a range the server does not have becomes an empty file.
     */
    private suspend fun letters(template: String, names: Set<String>) = coroutineScope {
        val together = Semaphore(6)
        for (name in names) {
            val folder = File(fonts, name)
            create(folder)
            val encoded = URLEncoder.encode(name, "UTF-8").replace("+", "%20")
            for (range in letterRanges) {
                val file = File(folder, "$range.pbf")
                if (file.exists()) continue
                launch {
                    together.withPermit {
                        val url = template.replace("{fontstack}", encoded).replace("{range}", range)
                        val bytes = bytes(url, orEmpty = true)
                        // Renamed once complete: a cut must not leave half a file.
                        val part = File.createTempFile(range, ".part", folder)
                        part.writeBytes(bytes)
                        // Another pack may have brought the same letters meanwhile.
                        if (!part.renameTo(file) && !(part.delete() && file.exists())) throw notWritten(file)
                    }
                }
            }
        }
    }

    private suspend fun bytes(url: String, orEmpty: Boolean = false): ByteArray = request(url) { response ->
        if (orEmpty && response.code == HTTP_NOT_FOUND) return@request ByteArray(0)
        response.expectOk()
        response.body.bytes()
    }

    /** Returns once [read] is over, even when cancelled: nothing writes to a file afterwards. */
    private suspend fun <T> request(url: String, range: String? = null, read: (Response) -> T): T = coroutineScope {
        val request = Request.Builder().url(url)
        if (range != null) request.header("Range", range)
        val call = http.newCall(request.build())
        val answer = async(Dispatchers.IO) {
            try {
                call.execute().use(read)
            } catch (error: IOException) {
                // "Socket closed" is how a cancelled call ends: not an error to report.
                ensureActive()
                throw error
            }
        }
        try {
            answer.await()
        } catch (stopped: CancellationException) {
            call.cancel()
            throw stopped
        }
    }

    private companion object {
        /** Folders being written, whichever instance does it. */
        val running: MutableSet<String> = Collections.newSetFromMap(ConcurrentHashMap())
    }
}

internal val json = Json { ignoreUnknownKeys = true }

private const val HTTP_RANGE_NOT_SATISFIABLE = 416
private const val BUFFER_BYTES = 64 * 1024
private val packId = Regex("[a-z0-9][a-z0-9-]{0,63}")
private val fingerprint = Regex("[0-9a-fA-F]{64}")

internal fun JsonObject.text(name: String): String? = (get(name) as? JsonPrimitive)?.contentOrNull

/** The id comes from the network: it must stay the name of a folder. */
private fun folder(parent: File, id: String): File {
    require(id.matches(packId)) { "Not the id of a pack: \"$id\"" }
    return File(parent, id)
}

private fun notWritten(file: File) = IOException("Cannot write ${file.path}")

private fun create(folder: File) {
    if (!folder.isDirectory && !folder.mkdirs() && !folder.isDirectory) throw notWritten(folder)
}

private fun rename(from: File, to: File) {
    if (!from.renameTo(to)) throw notWritten(to)
}

private fun remove(file: File) {
    if (file.exists() && !file.deleteRecursively()) throw IOException("Cannot delete ${file.path}")
}

private fun Response.expectOk() {
    // Without the query, which holds the API key.
    if (!isSuccessful) throw OfflineDownloadException("HTTP $code for ${request.url.encodedPath}")
}

private fun fingerprintOf(file: File): String {
    val digest = MessageDigest.getInstance("SHA-256")
    file.inputStream().use { input ->
        val buffer = ByteArray(BUFFER_BYTES)
        while (true) {
            val count = input.read(buffer)
            if (count < 0) break
            digest.update(buffer, 0, count)
        }
    }
    return digest.digest().joinToString("") { "%02x".format(java.util.Locale.ROOT, it) }
}

/** Font names used by the layers of a style; `text-font` may be an expression. */
private fun fontsOf(layers: JsonElement?): Set<String> {
    val fonts = mutableSetOf<String>()
    fun read(value: JsonElement?) {
        when (value) {
            is JsonArray -> value.forEach(::read)
            is JsonPrimitive -> if (value.isString && value.content.startsWith("Noto Sans")) fonts += value.content
            else -> Unit
        }
    }
    (layers as? JsonArray)?.forEach { layer -> read((layer.jsonObject["layout"] as? JsonObject)?.get("text-font")) }
    return fonts
}

/**
 * Blocks of 256 letters of the scripts written in Africa, as the server has
 * them: Latin, Arabic, Ethiopic, N'Ko, Vai, Tifinagh…
 */
private val letterRanges = listOf(
    "0-255",
    "256-511",
    "512-767",
    "768-1023",
    "1536-1791",
    "1792-2047",
    "2048-2303",
    "4608-4863",
    "4864-5119",
    "7680-7935",
    "8192-8447",
    "8448-8703",
    "11264-11519",
    "11520-11775",
    "42240-42495",
    "42496-42751",
    "42752-43007",
    "43776-44031",
    "64256-64511",
    "64512-64767",
    "64768-65023",
    "65024-65279",
)
