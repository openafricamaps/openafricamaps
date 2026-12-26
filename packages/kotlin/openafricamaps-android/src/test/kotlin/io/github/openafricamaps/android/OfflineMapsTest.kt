package io.github.openafricamaps.android

import androidx.sqlite.driver.bundled.BundledSQLiteDriver
import androidx.sqlite.execSQL
import io.github.openafricamaps.GeoBounds
import io.github.openafricamaps.GeoPoint
import io.github.openafricamaps.OamClient
import io.github.openafricamaps.OfflinePack
import io.github.openafricamaps.OfflineSearchFile
import java.io.File
import java.io.IOException
import java.security.MessageDigest
import java.util.Collections
import java.util.concurrent.TimeUnit
import kotlin.test.assertContentEquals
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertTrue
import kotlin.time.Duration.Companion.seconds
import kotlin.time.Instant
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.async
import kotlinx.coroutines.cancelAndJoin
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import mockwebserver3.Dispatcher
import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer
import mockwebserver3.RecordedRequest
import mockwebserver3.SocketEffect
import okio.Buffer
import org.junit.After
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

private val bamako = GeoPoint(12.6392, -8.0028)

/** Offline packs on plain files, with the SQLite the app will use. */
class OfflineMapsTest {
    @get:Rule
    val folder = TemporaryFolder()

    private val server = MockWebServer()
    private val sent: MutableList<RecordedRequest> = Collections.synchronizedList(mutableListOf())
    private val map = ByteArray(500_000) { (it % 251).toByte() }
    private lateinit var search: ByteArray

    /** Replaces the answer for the map file. */
    private var mapAnswer: ((RecordedRequest) -> MockResponse)? = null

    private val client by lazy { OamClient(server.url("/").toString(), apiKey = "secret", timeout = 5.seconds) }
    private val maps by lazy { OfflineMaps(client, folder.root) }

    @Before
    fun start() {
        search = searchDatabase(folder.newFile("source.sqlite"))
        server.dispatcher = object : Dispatcher() {
            override fun dispatch(request: RecordedRequest): MockResponse {
                sent += request
                val path = request.url.encodedPath
                return when {
                    path.endsWith("/download") -> mapAnswer?.invoke(request) ?: bytes(map)
                    path.endsWith("/search") -> bytes(search)
                    "/fonts/" in path -> if (path.endsWith("/0-255.pbf")) bytes(byteArrayOf(1)) else MockResponse(404)
                    "/sprites/" in path -> bytes(byteArrayOf(2))
                    else -> bytes(style(server.url("/").toString().trimEnd('/')).encodeToByteArray())
                }
            }
        }
        server.start()
    }

    @After
    fun stop() = server.close()

    private fun bytes(body: ByteArray, status: Int = 200) =
        MockResponse.Builder().code(status).body(Buffer().write(body)).build()

    private fun pack(createdAt: String = "2026-01-01T00:00:00Z", id: String = "bamako", withSearch: Boolean = true) =
        OfflinePack(
            id = id,
            name = "Bamako",
            bbox = GeoBounds(-8.12, 12.52, -7.88, 12.72),
            maxzoom = 14.0,
            sizeBytes = map.size.toLong(),
            sha256 = sha256(map),
            createdAt = Instant.parse(createdAt),
            search = if (withSearch) OfflineSearchFile(search.size.toLong(), sha256(search)) else null,
        )

    @Test
    fun `gives a style that reads nothing from the network`() = runBlocking {
        val steps = mutableListOf<Double>()
        val area = maps.download(pack(), lang = "fr") { steps += it }
        assertEquals(1.0, steps.last())
        assertEquals(steps.sorted(), steps)
        assertTrue(sent.any { it.target == "/v1/maps/styles/dark?lang=fr&key=secret" })

        val text = area.style()
        assertFalse("http" in text)
        assertFalse("secret" in text)
        val style = json.parseToJsonElement(text).jsonObject
        assertEquals(
            listOf("background", "roads"),
            style.getValue("layers").jsonArray.map { it.jsonObject.text("id") },
        )
        assertEquals(setOf("basemap"), style.getValue("sources").jsonObject.keys)
        val source = style.getValue("sources").jsonObject.getValue("basemap").jsonObject
        assertEquals(setOf("type", "url", "maxzoom"), source.keys)
        val url = assertNotNull(source.text("url"))
        assertTrue(url.startsWith("pmtiles://file:///"), url)
        assertTrue(url.endsWith("/openafricamaps/packs/bamako/map.pmtiles"), url)
        assertTrue(style.text("glyphs")!!.startsWith("file:///"))
        assertTrue(style.text("glyphs")!!.endsWith("/openafricamaps/fonts/{fontstack}/{range}.pbf"))
        assertTrue(style.text("sprite")!!.endsWith("/packs/bamako/sprite-light"))

        val installed = File(folder.root, "openafricamaps/packs/bamako")
        assertContentEquals(map, File(installed, "map.pmtiles").readBytes())
        assertTrue(File(installed, "sprite-light@2x.png").exists())
        val fonts = File(folder.root, "openafricamaps/fonts/Noto Sans Medium")
        assertEquals(1, File(fonts, "0-255.pbf").length())
        assertEquals(0, File(fonts, "1536-1791.pbf").length())
        assertTrue(fonts.list()!!.all { it.endsWith(".pbf") })
        assertFalse(File(folder.root, "openafricamaps/downloads/bamako").exists())
        assertFailsWith<IllegalStateException> { area.style(OamMapTheme.BLACK) }
        Unit
    }

    @Test
    fun `writes the address of a folder with a space`() = runBlocking {
        val area = OfflineMaps(client, folder.newFolder("Mes cartes")).download(pack())
        assertTrue("/Mes%20cartes/openafricamaps/packs/bamako/map.pmtiles" in area.style())
    }

    @Test
    fun `finds what is installed, and shares the letters`() = runBlocking {
        assertEquals(emptyList(), maps.installed())
        maps.download(pack())
        val installed = maps.installed().single()
        assertEquals(pack(), installed.pack)
        assertTrue(bamako in installed)
        assertFalse(GeoPoint(14.0, -8.0) in installed)
        sent.clear()

        val newer = pack(createdAt = "2026-02-01T00:00:00Z")
        assertTrue(installed.isOlderThan(newer))
        maps.download(newer)
        assertTrue(sent.none { "/fonts/" in it.target })
        assertFalse(maps.installed().single().isOlderThan(newer))

        maps.download(pack(id = "kayes"))
        assertEquals(listOf("bamako", "kayes"), maps.installed().map { it.pack.id })
        maps.delete("bamako")
        assertEquals(listOf("kayes"), maps.installed().map { it.pack.id })
    }

    @Test
    fun `goes on after a cut`() = runBlocking {
        mapAnswer = {
            MockResponse.Builder().body(Buffer().write(map))
                .onResponseBody(SocketEffect.ShutdownConnection)
                .build()
        }
        assertFailsWith<IOException> { maps.download(pack()) }
        assertEquals(emptyList(), maps.installed())
        val kept = File(folder.root, "openafricamaps/downloads/bamako/${sha256(map)}.pmtiles").length().toInt()
        assertTrue(kept in 1 until map.size, "kept $kept bytes")

        var range: String? = null
        mapAnswer = {
            range = it.headers["Range"]
            bytes(map.copyOfRange(kept, map.size), 206)
        }
        maps.download(pack())
        assertEquals("bytes=$kept-", range)
        assertContentEquals(map, File(folder.root, "openafricamaps/packs/bamako/map.pmtiles").readBytes())
    }

    @Test
    fun `starts again when the server ignores the range, and keeps a file already complete`() = runBlocking {
        val part = File(folder.root, "openafricamaps/downloads/bamako/${sha256(map)}.pmtiles")
        part.parentFile!!.mkdirs()
        part.writeBytes(map.copyOf(1000))
        maps.download(pack())
        assertContentEquals(map, File(folder.root, "openafricamaps/packs/bamako/map.pmtiles").readBytes())

        part.parentFile!!.mkdirs()
        part.writeBytes(map)
        mapAnswer = { MockResponse(416) }
        val steps = mutableListOf<Double>()
        maps.download(pack()) { steps += it }
        assertEquals(1.0, steps.last())
    }

    @Test
    fun `refuses a file that is not the one announced`() = runBlocking {
        maps.download(pack())
        sent.clear()
        mapAnswer = { bytes(byteArrayOf(1, 2, 3)) }
        assertFailsWith<OfflineDownloadException> { maps.download(pack(createdAt = "2026-02-01T00:00:00Z")) }
        assertEquals(2, sent.size, "one more try, from the start")
        // The version already there still works.
        maps.installed().single().use { assertEquals(1, it.search("gabriel").size) }
    }

    @Test
    fun `never shows the key in an error`() = runBlocking {
        mapAnswer = { MockResponse(403) }
        val error = assertFailsWith<OfflineDownloadException> { maps.download(pack()) }
        assertEquals("HTTP 403 for /v1/maps/offline/packs/bamako/download", error.message)
    }

    @Test
    fun `stops with its coroutine, refuses two at once, then goes on`() = runBlocking {
        mapAnswer = {
            MockResponse.Builder().body(Buffer().write(map)).throttleBody(100_000, 1, TimeUnit.SECONDS).build()
        }
        val started = CompletableDeferred<Unit>()
        val download = launch { maps.download(pack()) { started.complete(Unit) } }
        started.await()
        // Another instance, same folder.
        assertFailsWith<IllegalStateException> { OfflineMaps(client, folder.root).download(pack()) }
        download.cancelAndJoin()
        assertTrue(download.isCancelled)
        assertEquals(emptyList(), maps.installed())

        var range: String? = null
        mapAnswer = {
            range = it.headers["Range"]
            bytes(map)
        }
        maps.download(pack())
        assertTrue(range!!.startsWith("bytes="))
        assertEquals(1, maps.installed().size)
    }

    @Test
    fun `a listener that fails stops the download`() = runBlocking {
        assertFailsWith<IllegalArgumentException> { maps.download(pack()) { throw IllegalArgumentException("bug") } }
        maps.download(pack())
        assertEquals(1, maps.installed().size)
    }

    @Test
    fun `two packs may bring the same letters together`() = runBlocking {
        val areas = listOf("bamako", "kayes").map { id -> async { maps.download(pack(id = id)) } }
        areas.forEach { it.await() }
        assertEquals(2, maps.installed().size)
    }

    @Test
    fun `refuses an id that leaves its folder`() = runBlocking {
        for (id in listOf("..", "../fonts", "a/b", "")) {
            assertFailsWith<IllegalArgumentException> { maps.delete(id) }
            assertFailsWith<IllegalArgumentException> { maps.download(pack(id = id)) }
        }
    }

    @Test
    fun `searches by name and around a point`() = runBlocking {
        maps.download(pack()).use { area ->
            val found = area.search("HOPITAL gab", near = bamako).single()
            assertEquals("Hôpital Gabriel Touré", found.name)
            assertEquals(1201.0, found.distanceMeters!!, 3.0)
            assertEquals(null, area.search("hopital").single().distanceMeters)
            assertEquals(1, area.search("rue 14").size, "one line per street, not per piece")
            assertEquals(emptyList(), area.search("\" - "))
            assertEquals(emptyList(), area.search("a\"b"))
            assertEquals(emptyList(), area.search("  "))
            assertEquals("𞤆𞤵𞤤𞤢𞤪", area.search("𞤆𞤵𞤤").single().name)

            assertEquals(listOf("near", "far"), area.nearby(bamako, "pharmacie").map { it.id })
            assertEquals(4, area.nearby(bamako, radiusMeters = 5000).size)
            val near = area.nearby(bamako, "pharmacie", radiusMeters = 500).single()
            assertEquals(111.0, near.distanceMeters!!, 2.0)
            assertEquals("Hôpital Gabriel Touré, Commune III", area.suggest("gabriel").single().label)

            area.close()
            assertEquals(1, area.search("gabriel").size, "opens again")
        }
    }

    @Test
    fun `says when a pack cannot be searched`() = runBlocking {
        val area = maps.download(pack(withSearch = false))
        assertEquals(emptyList(), area.suggest("gabriel"))
        assertFailsWith<IllegalStateException> { area.search("gabriel") }

        val file = folder.newFile("future.sqlite")
        search = searchDatabase(file, version = 2)
        val newer = maps.download(pack())
        assertFailsWith<UnsupportedOperationException> { newer.search("gabriel") }
        Unit
    }
}

private fun sha256(bytes: ByteArray) =
    MessageDigest.getInstance("SHA-256").digest(bytes).joinToString("") { "%02x".format(it) }

private fun style(server: String) = """
{
  "version": 8,
  "glyphs": "$server/static/maps/fonts/{fontstack}/{range}.pbf",
  "sprite": "$server/static/maps/sprites/protomaps/light",
  "metadata": {"openafricamaps:theme": "light"},
  "sources": {
    "basemap": {"type": "vector", "tiles": ["$server/v1/maps/tiles/basemap/{z}/{x}/{y}.pbf?key=secret"], "maxzoom": 15},
    "oam": {"type": "vector", "tiles": ["$server/v1/maps/tiles/admin/{z}/{x}/{y}.pbf?key=secret"]}
  },
  "layers": [
    {"id": "background", "type": "background"},
    {"id": "roads", "type": "symbol", "source": "basemap", "layout": {"text-font": [
      "case", true, ["literal", ["Noto Sans Medium"]], ["literal", ["Noto Sans Regular"]]
    ]}},
    {"id": "admin-area", "type": "line", "source": "oam"}
  ]
}"""

/** The tables written by `oam offline-pack`, with a few entries. */
private fun searchDatabase(file: File, version: Int = 1): ByteArray {
    BundledSQLiteDriver().open(file.path).use { database ->
        database.execSQL(
            """CREATE TABLE entries (
              id INTEGER PRIMARY KEY, kind TEXT, importance INTEGER, source_id TEXT,
              name TEXT, aliases TEXT, search_extra TEXT, category TEXT, osm_tag TEXT,
              area TEXT, country TEXT, address TEXT, phone TEXT, opening_hours TEXT,
              lat REAL, lng REAL)""",
        )
        database.execSQL(
            """CREATE VIRTUAL TABLE entries_fts USING fts5(name, aliases, search_extra,
              content='entries', content_rowid='id', tokenize="unicode61 remove_diacritics 2")""",
        )
        database.execSQL("CREATE VIRTUAL TABLE entries_rtree USING rtree(id, min_lng, max_lng, min_lat, max_lat)")
        database.execSQL("PRAGMA user_version = $version")
        fun add(kind: String, id: String, name: String, category: String, lat: Double) = database.prepare(
            """INSERT INTO entries (kind, importance, source_id, name, category, area, country, lat, lng)
              VALUES (?, 1, ?, ?, ?, 'Commune III', 'ML', ?, -8.0028)""",
        ).use {
            it.bindText(1, kind)
            it.bindText(2, id)
            it.bindText(3, name)
            it.bindText(4, category)
            it.bindDouble(5, lat)
            it.step()
        }
        add("place", "n1", "Hôpital Gabriel Touré", "hopital", 12.65)
        add("place", "near", "Pharmacie A", "pharmacie", 12.6402)
        add("place", "far", "Pharmacie B", "pharmacie", 12.6502)
        add("place", "adlam", "𞤆𞤵𞤤𞤢𞤪", "ecole", 12.66)
        add("street", "w1", "Rue 14", "residential", 12.64)
        add("street", "w2", "Rue 14", "residential", 12.641)
        database.execSQL("INSERT INTO entries_fts(entries_fts) VALUES('rebuild')")
        database.execSQL("INSERT INTO entries_rtree SELECT id, lng, lng, lat, lat FROM entries")
    }
    return file.readBytes()
}
