package io.github.openafricamaps

import java.io.IOException
import java.util.concurrent.TimeUnit
import kotlin.test.AfterTest
import kotlin.test.Test
import kotlin.test.assertContentEquals
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlin.time.Duration.Companion.milliseconds
import kotlin.time.measureTime
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import mockwebserver3.MockResponse

class OamClientTest {
    private val api = FakeApi()

    @AfterTest
    fun close() = api.close()

    // ── Addresses ───────────────────────────────────────────────────────────

    @Test
    fun `accepts a base URL with or without v1`() {
        for (url in listOf("https://maps.test", "https://maps.test/", " https://maps.test/v1/ ")) {
            assertEquals("https://maps.test/v1", OamClient(url).baseUrl)
        }
        assertEquals("https://maps.test/oam/v1/maps/styles/light", OamClient("https://maps.test/oam").styleUrl())
        assertFailsWith<IllegalArgumentException> { OamClient("maps.test") }
    }

    @Test
    fun `encodes what the user writes`() = runBlocking {
        api.data("[]")
        api.client().geocode("Marché & café + 50% / é#?")
        assertEquals("Marché & café + 50% / é#?", api.taken().url.queryParameter("q"))

        api.data("""{"id":"a","name":"A","slug":"a","level":1}""")
        api.client().area("a/b ?é")
        assertEquals("/v1/regions/areas/a%2Fb%20%3F%C3%A9", api.taken().target)
    }

    @Test
    fun `writes small coordinates without an exponent`() = runBlocking {
        // Accra and Greenwich: Kotlin alone would write 5.0E-4.
        assertEquals("5.55,-0.0005", GeoPoint(5.55, -0.0005).toString())
        assertEquals("0,0.0000001", GeoPoint(0.0, 0.0000001).toString())
        api.data("""{"points":[],"engine":"osrm"}""")
        api.client().nearest(GeoPoint(5.55, -0.0005))
        assertEquals("/v1/routes/nearest?at=5.55,-0.0005", api.taken().readable)
    }

    @Test
    fun `sends the key in a header, and in the addresses it returns only`() = runBlocking {
        val oam = api.client(apiKey = " secret ")
        api.data("[]")
        oam.countries()
        val request = api.taken()
        assertEquals("Bearer secret", request.headers["Authorization"])
        assertFalse("secret" in request.target)

        val base = api.address + "v1"
        assertEquals("$base/maps/styles/dark?lang=fr&key=secret", oam.styleUrl("dark", "fr"))
        assertEquals("$base/maps/tiles/basemap.pmtiles?key=secret", oam.pmtilesUrl())
        assertEquals("$base/maps/offline/packs/a%20b/download?key=secret", oam.offlinePackDownloadUrl("a b"))
        assertEquals("$base/maps/offline/packs/a%20b/search?key=secret", oam.offlinePackSearchUrl("a b"))
        assertEquals("${api.address}legal", oam.legalUrl())

        api.data("[]")
        api.client(apiKey = "  ").countries()
        assertNull(api.taken().headers["Authorization"])
    }

    @Test
    fun `writes the address of a picture`() {
        val url = OamClient("https://maps.test").staticMapUrl(
            bamako,
            zoom = 14.0,
            size = "600x400",
            theme = StaticMapTheme.DARK,
            format = StaticMapFormat.WEBP,
            scale = 2,
            quality = 80,
            markers = listOf("12.6392,-8.0028,#C4502A,A", "12.65,-7.98"),
            path = listOf(bamako, badalabougou),
        )
        val query = okhttp3.HttpUrl.Builder().scheme("https").host("x").encodedQuery(url.substringAfter('?')).build()
        assertEquals("14", query.queryParameter("zoom"))
        assertEquals("dark", query.queryParameter("theme"))
        assertEquals("webp", query.queryParameter("format"))
        assertEquals("12.6392,-8.0028,#C4502A,A|12.65,-7.98", query.queryParameter("markers"))
        assertEquals("12.6392,-8.0028;12.65,-7.98", query.queryParameter("path"))
        assertEquals(
            "https://maps.test/v1/maps/static?center=12.6392,-8.0028",
            java.net.URLDecoder.decode(OamClient("https://maps.test").staticMapUrl(bamako), "UTF-8"),
        )
    }

    // ── Answers ─────────────────────────────────────────────────────────────

    @Test
    fun `gives the whole envelope`() = runBlocking {
        api.answer(
            """{"data":[],"requestId":"req_1","future":1,
              "meta":{"count":0,"nextCursor":"abc","future":{"a":1},
                "modeFallback":{"requested":"truck","used":"driving","message":"By car"}},
              "attribution":[{"source":"OpenStreetMap","license":"ODbL-1.0","url":"https://osm.org"}]}""",
        )
        val answer = api.client().places()
        assertEquals("req_1", answer.requestId)
        assertEquals("abc", answer.meta.nextCursor)
        assertEquals(0, answer.meta.count)
        assertTrue("future" in answer.meta.json)
        assertEquals(ModeFallback(TransportMode.TRUCK, TransportMode.DRIVING, "By car"), answer.meta.modeFallback)
        assertEquals("OpenStreetMap", answer.attribution.single().source)
    }

    @Test
    fun `survives fields and values of a newer server`() = runBlocking {
        api.data(
            """{"version":"v9","features":{"places":true,"trafficFlow":false},"modes":["driving","hovercraft"]}""",
        )
        val can = api.client().capabilities().data
        assertEquals(listOf(TransportMode.DRIVING), can.modes)
        assertTrue(can.has("places"))
        assertTrue(can.has("unheardOf"))
        assertFalse(can.has("trafficFlow"))

        api.data(
            """{"engine":"osrm","routes":[{"distanceMeters":10,"durationSeconds":2,"future":true,
              "geometry":{"type":"LineString","coordinates":[[-8.0028,12.6392],[-7.98,12.65]]},
              "legs":[{"distanceMeters":10,"durationSeconds":2,"maneuvers":[
                {"type":"teleport","modifier":"upwards","streetName":null,"distanceMeters":0,"durationSeconds":0,
                 "location":{"latitude":12.6392,"longitude":-8.0028},"importance":"normal"},
                {"type":"turn","modifier":"slight left","streetName":"Rue 14","distanceMeters":10,
                 "durationSeconds":2,"location":{"latitude":12.65,"longitude":-7.98},"importance":"normal"}]}]}]}""",
        )
        val route = api.client().directions(bamako, badalabougou).data.routes.single()
        assertEquals(listOf(bamako, badalabougou), route.points)
        val (unknown, turn) = route.legs.single().maneuvers
        assertEquals(ManeuverType.CONTINUE, unknown.type)
        assertNull(unknown.modifier)
        assertEquals(ManeuverModifier.SLIGHT_LEFT, turn.modifier)
    }

    @Test
    fun `reads boundaries of the two shapes`() = runBlocking {
        val ring = "[[0,0],[1,0],[1,1],[0,0]]"
        fun locality(boundary: String) =
            """{"id":"1","name":"A","slug":"a","kind":"CITY","location":null,"boundary":$boundary}"""
        api.data(
            "[" + listOf(
                """{"type":"Polygon","coordinates":[$ring,$ring]}""",
                """{"type":"MultiPolygon","coordinates":[[$ring],[$ring]]}""",
                "null",
            ).joinToString(",", transform = ::locality) + "]",
        )
        val (one, two, none) = api.client().localities(geometry = true).data
        assertEquals(1, one.boundary.single().holes.size)
        assertEquals(GeoPoint(latitude = 0.0, longitude = 1.0), one.boundary.single().outline[1])
        assertEquals(2, two.boundary.size)
        assertTrue(none.boundary.isEmpty())
    }

    @Test
    fun `gives one entry per item of a batch`() = runBlocking {
        api.data(
            """[{"index":0,"ok":true,"results":[{"source":"osm","type":"street","id":null,"name":"Rue 14",
              "countryCode":"ML","location":null,"confidence":null}]},{"index":1,"ok":false,"error":"TOO_LONG"}]""",
        )
        val (found, failed) = api.client().geocodeBatch(listOf(GeocodeQuery("rue 14", at = bamako))).data
        assertEquals("Rue 14", found.value?.single()?.label)
        assertFalse(failed.ok)
        assertEquals("TOO_LONG", failed.error)
        assertEquals(
            """{"items":[{"q":"rue 14","at":{"latitude":12.6392,"longitude":-8.0028}}]}""",
            api.taken().body!!.utf8(),
        )
    }

    // ── Errors and retries ──────────────────────────────────────────────────

    @Test
    fun `an error says everything the API said`() = runBlocking {
        api.answer(
            """{"error":{"code":"INVALID_PARAMETER","message":"Bad","field":"near","docs":"https://d","requestId":"req_2"}}""",
            400,
        )
        val error = assertFailsWith<OamApiException> { api.client().places() }
        assertEquals(
            listOf("INVALID_PARAMETER", "Bad", 400, "near", "https://d", "req_2"),
            listOf(error.code, error.message, error.status, error.field, error.docs, error.requestId),
        )
        assertEquals(1, api.requestCount)
    }

    @Test
    fun `survives a page that is not JSON`() = runBlocking {
        api.answer("<html>Bad gateway</html>", 502)
        val refused = assertFailsWith<OamApiException> { api.client().countries() }
        assertEquals("HTTP_502", refused.code)
        assertEquals("Request failed with HTTP 502", refused.message)
        for (body in listOf("<html>Wi-Fi login</html>", "{}", "[]", """{"data":[{"code":1}]}""", """{"data":null}""")) {
            api.answer(body)
            assertEquals("INVALID_RESPONSE", assertFailsWith<OamApiException> { api.client().countries() }.code)
        }
    }

    @Test
    fun `tries again after 429 and 503`() = runBlocking {
        api.answer("", 429)
        api.answer("", 503)
        api.data("[]")
        val spent = measureTime { assertTrue(api.client().countries().data.isEmpty()) }
        assertEquals(3, api.requestCount)
        assertTrue(spent >= 600.milliseconds, "waits 200 then 400 ms, not $spent")
    }

    @Test
    fun `sends the body again`() = runBlocking {
        api.answer("", 503)
        api.data("""{"total":0,"categories":[]}""")
        api.client().aggregatePlaces(bamako, radiusMeters = 500)
        assertEquals(api.taken().body, api.taken().body)
    }

    @Test
    fun `gives up after the retries, whatever Retry-After says`() = runBlocking {
        // OkHttp has its own retry for "Retry-After: 0", which must not add up.
        repeat(4) { api.answer("""{"error":{"code":"BUSY"}}""", 503, "Retry-After" to "0") }
        assertEquals("BUSY", assertFailsWith<OamApiException> { api.client().countries() }.code)
        assertEquals(3, api.requestCount)
        assertFailsWith<OamApiException> { api.client(maxRetries = 0).countries() }
        assertEquals(4, api.requestCount)
    }

    @Test
    fun `waits as long as the server asks, up to ten seconds`() = runBlocking {
        api.answer("", 429, "Retry-After" to "1")
        api.data("[]")
        val spent = measureTime { api.client().countries() }
        assertTrue(spent >= 1000.milliseconds, "$spent")
        assertEquals(10_000, retryDelay("3600", 0).inWholeMilliseconds)
        assertEquals(10_000, retryDelay("99999999999999999999", 0).inWholeMilliseconds)
        assertContentEquals(
            listOf(200L, 400L, 800L),
            listOf(null, "Wed, 21 Oct 2026 07:28:00 GMT", "-5").mapIndexed { i, value ->
                retryDelay(value, i).inWholeMilliseconds
            },
        )
    }

    @Test
    fun `stops when the server is too slow or away`() = runBlocking {
        api.answer(MockResponse.Builder().headersDelay(5, TimeUnit.SECONDS).body("{}").build())
        assertFailsWith<IOException> { api.client(timeout = 200.milliseconds).countries() }
        val address = api.address
        api.close()
        assertFailsWith<IOException> { OamClient(address).countries() }
        Unit
    }

    @Test
    fun `cancelling the coroutine stops the request`() = runBlocking {
        api.answer(MockResponse.Builder().headersDelay(4, TimeUnit.SECONDS).body("{}").build())
        withTimeout(2000) {
            val job = launch { api.client().countries() }
            delay(200)
            job.cancel()
            job.join()
        }
    }
}
