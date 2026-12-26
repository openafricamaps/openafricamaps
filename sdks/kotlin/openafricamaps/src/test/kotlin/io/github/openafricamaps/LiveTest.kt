package io.github.openafricamaps

import io.github.openafricamaps.adapters.GoogleMapsAdapter
import io.github.openafricamaps.adapters.MapboxAdapter
import kotlin.test.Test
import kotlin.test.assertContains
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertNotEquals
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlin.time.Clock
import kotlin.time.Duration.Companion.seconds
import kotlin.time.Instant
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.flow.takeWhile
import kotlinx.coroutines.flow.toList
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import okhttp3.OkHttpClient
import okhttp3.Request
import org.junit.Assume.assumeTrue

/**
 * Calls every method on a running service that holds Mali. It only reads, and
 * does nothing unless `OAM_URL` is set, e.g. to `http://localhost:3005`, with
 * `OAM_KEY` when the server wants a key.
 */
class LiveTest {
    private val url = System.getenv("OAM_URL").orEmpty()

    private fun live(test: suspend CoroutineScope.(OamClient) -> Unit) {
        assumeTrue("OAM_URL is not set", url.isNotEmpty())
        runBlocking { test(OamClient(url, System.getenv("OAM_KEY"))) }
    }

    @Test
    fun service() = live { oam ->
        assertEquals("ok", oam.health().data.status)
        val can = oam.capabilities().data
        assertTrue(can.has("routing"))
        assertContains(can.modes.orEmpty(), TransportMode.DRIVING)
    }

    @Test
    fun search() = live { oam ->
        assertTrue(oam.search("pharmacie", near = bamako, limit = 5).data.places.isNotEmpty())
        assertNotNull(oam.geocode("Badalabougou", country = "ml").data.first().location)
        assertTrue(oam.autocomplete("badala", country = "ml").data.first().matchedSubstrings.isNotEmpty())

        val batch = oam.geocodeBatch(listOf(GeocodeQuery("Bamako", "ml"), GeocodeQuery("zzzzqqqq", "ml"))).data
        assertEquals(listOf(0, 1), batch.map { it.index })
        assertTrue(batch.first().value.orEmpty().isNotEmpty())

        val here = oam.reverse(bamako, ReverseDetail.ADDRESS, "fr")
        assertEquals("ML", here.data.country.code.uppercase())
        assertTrue(here.data.humanAddress.isNotEmpty())
        assertTrue(here.attribution.isNotEmpty())
        val points = oam.reverseBatch(listOf(bamako, GeoPoint(0.0, 0.0))).data
        assertNotNull(points.first().value)
        assertEquals(false, points.last().ok)

        val checked = oam.validateAddress("Rue 14, Badalabougou, Bamako").data
        assertNotEquals("NOT_FOUND", checked.verdict)
        assertEquals(3, checked.parts.size)
        val code = oam.encodePlusCode(bamako, near = bamako).data
        assertEquals(code.code, oam.decodePlusCode(code.shortCode!!, near = bamako).data.code)
    }

    @Test
    fun places() = live { oam ->
        val first = oam.places(country = "ml", category = "pharmacie", limit = 3)
        assertEquals(3, first.data.size)
        val next = oam.places(country = "ml", category = "pharmacie", limit = 3, cursor = first.meta.nextCursor)
        assertNotEquals(first.data.first().id, next.data.first().id)
        assertEquals(first.data.first().name, oam.place(first.data.first().id).data.name)
        assertTrue(oam.categories().data.isNotEmpty())
        assertTrue(oam.aggregatePlaces(bamako, 1000).data.total > 0)
        val square = listOf(GeoPoint(12.63, -8.01), GeoPoint(12.63, -7.99), GeoPoint(12.65, -7.99), GeoPoint(12.65, -8.01))
        assertTrue(oam.aggregatePlaces(GeoPolygon(square)).data.categories.isNotEmpty())
    }

    @Test
    fun regions() = live { oam ->
        assertContains(oam.countries().data.map { it.code }, "ML")
        assertEquals("Africa/Bamako", oam.country("ml").data.timezone)
        val region = oam.areas("ml", level = 1).data.first()
        val inside = oam.areas("ml", parent = region.id).data.first()
        assertEquals(region.id, oam.area(inside.id).data.breadcrumb.first().id)
        val quarter = oam.localities("ml", q = "badalabougou", geometry = true, limit = 1).data.first()
        assertTrue(quarter.boundary.first().outline.size > 3)
        assertEquals("Africa/Bamako", oam.timeZone(bamako, lang = "fr").data.timeZone)
        val zones = oam.geofence(
            listOf(GeofencePoint(bamako, "here"), GeofencePoint(badalabougou)),
            listOf(GeofenceZone.Circle("start", bamako, 300)),
        ).data
        assertEquals(GeofenceResult("here", listOf("start")), zones.first())
        assertEquals("start", zones.last().nearest?.zone)
    }

    @Test
    fun routes() = live { oam ->
        val trip = oam.directions(bamako, badalabougou, mode = TransportMode.MOTORCYCLE)
        assertNull(trip.meta.modeFallback)
        val route = trip.data.routes.first()
        assertTrue(route.points.size > 10)
        val via = oam.directions(
            bamako,
            badalabougou,
            via = listOf(GeoPoint(12.645, -7.995)),
            avoid = listOf(AvoidFeature.UNPAVED),
        )
        assertTrue(via.data.routes.isNotEmpty())
        assertTrue(oam.placesAlongRoute(route.points, bufferMeters = 200, limit = 5).data.isNotEmpty())
        val guided = oam.navigation(bamako, badalabougou, lang = "fr").data
        assertNotNull(guided.routes.first().legs.first().maneuvers.first().instruction)
        assertTrue(oam.eta(bamako, badalabougou).data.durationSeconds > 60)
        assertTrue(oam.matrix(listOf(bamako, badalabougou)).data.durations[0][1]!! > 60)
        val third = GeoPoint(12.62, -8.01)
        assertEquals(setOf(0, 1, 2), oam.optimize(listOf(bamako, badalabougou, third)).data.waypointOrder.toSet())
        assertTrue(oam.nearest(bamako).data.points.isNotEmpty())
        val start = Clock.System.now()
        val track = route.points.take(20).mapIndexed { i, point -> TrackPoint(point, start + (i * 10).seconds, 10.0) }
        assertTrue(oam.mapMatching(track).data.segments.isNotEmpty())
        val zones = oam.isochrone(bamako, listOf(5, 10)).data
        assertEquals(2, zones.size)
        assertTrue(zones.first().polygon!!.outline.size > 3)

        val fleet = oam.optimizeFleet(
            listOf(FleetVehicle("a", bamako, maxStops = 2), FleetVehicle("b", badalabougou, maxStops = 2)),
            listOf(
                FleetStop("1", GeoPoint(12.641, -8.0)),
                FleetStop("2", GeoPoint(12.648, -7.985)),
                FleetStop("3", GeoPoint(12.635, -8.01)),
            ),
        ).data
        assertTrue(fleet.unassigned.isEmpty())
        assertEquals(3, fleet.tours.sumOf { it.stops.size })
        assertTrue(fleet.tours.first().points.isNotEmpty())
    }

    @Test
    fun maps() = live { oam ->
        assertTrue(oam.mapStyles().data.map { it.id }.containsAll(listOf("light", "dark")))
        assertTrue(oam.mapMetadata().data.coverage.countries.isNotEmpty())
        val picture = oam.staticMapUrl(
            bamako,
            zoom = 14.0,
            format = StaticMapFormat.PNG,
            markers = listOf("12.6392,-8.0028,#C4502A,A"),
            path = listOf(bamako, badalabougou),
        )
        val urls = listOf(oam.styleUrl(), oam.legalUrl(), picture) +
            oam.offlinePacks().data.map { oam.offlinePackSearchUrl(it.id) }
        val http = OkHttpClient()
        for (address in urls) {
            http.newCall(Request.Builder().url(address).build()).execute().use { assertEquals(200, it.code, address) }
        }
    }

    @Test
    fun refusal() = live { oam ->
        val error = assertFailsWith<OamApiException> { oam.place("n0") }
        assertEquals(404, error.status)
        assertNotNull(error.docs)
        assertNotNull(error.requestId)
    }

    @Test
    fun adapters() = live { oam ->
        val google = GoogleMapsAdapter(oam)
        listOf(
            google.directions(bamako, badalabougou, language = "fr-FR"),
            google.geocode("Badalabougou", region = "ml"),
            google.reverseGeocode(bamako),
            google.placeAutocomplete("badala", region = "ml"),
            google.nearbySearch(bamako, type = "pharmacie"),
            google.distanceMatrix(listOf(bamako), listOf(badalabougou)),
            google.timezone(bamako),
        ).forEach { assertEquals("\"OK\"", it["status"].toString()) }
        val mapbox = MapboxAdapter(oam)
        listOf(
            mapbox.getDirections(listOf(bamako, badalabougou), language = "fr"),
            mapbox.getMatrix(listOf(bamako, badalabougou)),
            mapbox.getOptimization(listOf(bamako, badalabougou, GeoPoint(12.63, -8.01))),
        ).forEach { assertEquals("\"Ok\"", it["code"].toString()) }
        listOf(
            mapbox.getIsochrone(bamako, listOf(5)),
            mapbox.forwardGeocode("Badalabougou", country = "ml"),
            mapbox.reverseGeocode(bamako),
        ).forEach { assertNotEquals("[]", it["features"].toString()) }
    }

    @Test
    fun `a whole guided drive`() = live { oam ->
        // One point every 5 seconds, 50 m apart: 36 km/h.
        var now = Instant.parse("2026-01-01T09:00:00Z")
        coroutineScope {
            val session = NavigationSession(
                oam,
                badalabougou,
                scope = this,
                options = NavigationOptions(mode = TransportMode.MOTORCYCLE, lang = "fr"),
                clock = object : Clock {
                    override fun now() = now
                },
            )
            val events = mutableListOf<NavigationEvent>()
            val listening = launch { session.events.takeWhile { it !is NavigationEvent.Arrival }.toList(events) }
            session.start(bamako)
            val drive = RouteDrive(session.route!!.points)
            var meters = 0.0
            while (meters < drive.lengthMeters + 50) {
                now += 5.seconds
                session.updatePosition(drive.at(meters).point)
                meters += 50
            }
            assertEquals(NavigationStatus.ARRIVED, session.state.status)
            listening.join()
            assertTrue(events.count { it is NavigationEvent.Announcement && it.text != null } > 3)
            assertTrue(events.none { it is NavigationEvent.Problem || it is NavigationEvent.OffRoute })
        }
    }
}
