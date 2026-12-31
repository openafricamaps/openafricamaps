package io.github.openafricamaps

import java.io.File
import java.lang.reflect.Modifier
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue
import kotlin.time.Duration.Companion.minutes
import kotlin.time.Instant
import kotlinx.coroutines.runBlocking

/** Every endpoint, with every option. */
class EndpointsTest {
    private val nine = Instant.parse("2026-01-01T09:00:00Z")
    private val here = "12.6392,-8.0028"
    private val there = "12.65,-7.98"
    private val herePoint = """{"latitude":12.6392,"longitude":-8.0028}"""
    private val therePoint = """{"latitude":12.65,"longitude":-7.98}"""

    @Test
    fun `reads with GET`() = check(
        """/v1/places/geocode?q=a&country=ml&lang=fr&at=$here&limit=3&worldwide=true""" to
            { geocode("a", "ml", "fr", bamako, 3, true) },
        """/v1/places/autocomplete?q=a&country=ml&lang=fr&at=$here&limit=3&worldwide=false""" to
            { autocomplete("a", "ml", "fr", bamako, 3, false) },
        """/v1/places/geocode/reverse?at=$here&detail=address&language=fr""" to
            { reverse(bamako, ReverseDetail.ADDRESS, "fr") },
        """/v1/places/address-validation?address=Rue 14&country=ml&near=$here""" to
            { validateAddress("Rue 14", "ml", bamako) },
        """/v1/places/plus-codes?at=$here&near=$there&length=11""" to
            { encodePlusCode(bamako, badalabougou, 11) },
        """/v1/places/plus-codes?code=JXQW+MV&near=$here""" to { decodePlusCode("JXQW+MV", bamako) },
        """/v1/places/search?q=a&country=ml&near=$here&radius=500&limit=3&worldwide=true""" to
            { search("a", "ml", bamako, 500, 3, true) },
        """/v1/places?country=ml&area=1&locality=2&q=a&category=bank&source=osm&near=$here&radius=500""" +
            """&bbox=-8.1,12.5,-7.9,12.7&openNow=true&limit=3&cursor=c""" to {
                places(
                    "ml", "1", "2", "a", "bank", "osm", bamako, 500, GeoBounds(-8.1, 12.5, -7.9, 12.7), true, 3, "c",
                )
            },
        """/v1/places""" to { places() },
        """/v1/places/n1""" to { place("n1") },
        """/v1/places/categories""" to { categories() },
        """/v1/regions/countries""" to { countries() },
        """/v1/regions/countries/ml""" to { country("ml") },
        """/v1/regions/countries/ml/areas?level=2&parent=p&q=a&limit=3""" to { areas("ml", 2, "p", "a", 3) },
        """/v1/regions/areas/kayes""" to { area("kayes") },
        """/v1/regions/timezone?at=$here&time=2026-01-01T09:00:00Z&language=fr""" to { timeZone(bamako, nine, "fr") },
        """/v1/regions/localities?country=ml&q=a&kind=CITY,TOWN&area=1&limit=3&geometry=true""" to
            { localities("ml", "a", "CITY,TOWN", "1", 3, true) },
        """/v1/regions/localities/l1?geometry=true""" to { locality("l1", true) },
        """/v1/regions/localities/l1""" to { locality("l1") },
        """/v1/routes/directions?from=$here&to=$there&mode=motorcycle&alternatives=true&avoid=tolls,unpaved""" +
            """&departure_time=2026-01-01T09:00:00Z""" to {
                directions(
                    bamako,
                    badalabougou,
                    mode = TransportMode.MOTORCYCLE,
                    alternatives = true,
                    avoid = listOf(AvoidFeature.TOLLS, AvoidFeature.UNPAVED),
                    departureTime = nine,
                )
            },
        """/v1/routes/navigation?from=$here&to=$there&mode=truck&language=fr&avoid=ferries""" +
            """&departure_time=2026-01-01T09:00:00Z&destination_name=Chez moi""" to {
                navigation(
                    bamako, badalabougou, TransportMode.TRUCK, "fr", listOf(AvoidFeature.FERRIES), nine, "Chez moi",
                )
            },
        """/v1/routes/eta?from=$here&to=$there&mode=walking&depart_at=2026-01-01T09:00:00Z&avoid=highways""" to
            { eta(bamako, badalabougou, TransportMode.WALKING, nine, listOf(AvoidFeature.HIGHWAYS)) },
        """/v1/routes/matrix?origins=$here;$there&destinations=$there&mode=cycling""" to
            { matrix(listOf(bamako, badalabougou), listOf(badalabougou), TransportMode.CYCLING) },
        """/v1/routes/nearest?at=$here&mode=driving&number=2""" to { nearest(bamako, TransportMode.DRIVING, 2) },
        """/v1/routes/isochrone?center=$here&contours=5,10&mode=tricycle&departure_time=2026-01-01T09:00:00Z""" to
            { isochrone(bamako, listOf(5, 10), TransportMode.TRICYCLE, nine) },
        """/v1/maps/styles""" to { mapStyles() },
        """/v1/maps/metadata""" to { mapMetadata() },
        """/v1/maps/offline/packs""" to { offlinePacks() },
        """/v1/capabilities""" to { capabilities() },
        """/v1/health""" to { health() },
    )

    @Test
    fun `reads with POST`() = check(
        """/v1/places/geocode/batch {"items":[{"q":"a","country":"ml","lang":"fr","at":$herePoint,"limit":3},{"q":"b"}]}""" to
            { geocodeBatch(listOf(GeocodeQuery("a", "ml", "fr", bamako, 3), GeocodeQuery("b"))) },
        """/v1/places/geocode/reverse/batch {"points":[{"latitude":12.6392,"longitude":-8.0028,"detail":"address"}]}""" to
            { reverseBatch(listOf(bamako), ReverseDetail.ADDRESS) },
        """/v1/places/along-route {"route":{"type":"LineString","coordinates":[[-8.0028,12.6392],[-7.98,12.65]]},""" +
            """"bufferMeters":200,"category":"bank","q":"a","openNow":true,"limit":3}""" to
            { placesAlongRoute(listOf(bamako, badalabougou), 200, "bank", "a", true, 3) },
        """/v1/places/aggregate {"center":$herePoint,"radiusMeters":500,"categories":["bank"]}""" to
            { aggregatePlaces(bamako, 500, listOf("bank")) },
        """/v1/places/aggregate {"polygon":{"type":"Polygon","coordinates":[[[0.0,0.0],[1.0,0.0],[1.0,1.0],[0.0,0.0]]]}}""" to
            { aggregatePlaces(GeoPolygon(listOf(GeoPoint(0.0, 0.0), GeoPoint(0.0, 1.0), GeoPoint(1.0, 1.0)))) },
        """/v1/regions/geofence {"points":[{"id":"moto","latitude":12.6392,"longitude":-8.0028},$therePoint],""" +
            """"zones":[{"id":"a","area":"commune-i"},{"id":"b","center":$herePoint,"radiusMeters":200},""" +
            """{"id":"c","polygon":{"type":"Polygon","coordinates":[[[0.0,0.0],[1.0,0.0],[0.0,0.0]]]}}]}""" to {
                geofence(
                    listOf(GeofencePoint(bamako, "moto"), GeofencePoint(badalabougou)),
                    listOf(
                        GeofenceZone.Area("a", "commune-i"),
                        GeofenceZone.Circle("b", bamako, 200),
                        GeofenceZone.Polygon(
                            "c",
                            GeoPolygon(listOf(GeoPoint(0.0, 0.0), GeoPoint(0.0, 1.0), GeoPoint(0.0, 0.0))),
                        ),
                    ),
                )
            },
        """/v1/routes/directions {"waypoints":[$herePoint,$therePoint,$herePoint],"mode":"driving",""" +
            """"alternatives":false,"avoid":["tolls"],"departure_time":"2026-01-01T09:00:00Z"}""" to {
                directions(
                    bamako, bamako, listOf(badalabougou), TransportMode.DRIVING, false, listOf(AvoidFeature.TOLLS), nine,
                )
            },
        """/v1/routes/directions {"waypoints":[$herePoint,$therePoint,$herePoint]}""" to
            { directions(bamako, bamako, via = listOf(badalabougou)) },
        """/v1/routes/map-matching {"mode":"driving","path":[{"latitude":12.6392,"longitude":-8.0028,""" +
            """"timestamp":1767258000,"accuracyMeters":10.0},$therePoint]}""" to {
                mapMatching(listOf(TrackPoint(bamako, nine, 10.0), TrackPoint(badalabougou)), TransportMode.DRIVING)
            },
        """/v1/routes/optimize {"waypoints":[$herePoint,$therePoint],"mode":"driving","roundtrip":false,""" +
            """"source":"first","destination":"last"}""" to {
                optimize(
                    listOf(bamako, badalabougou), TransportMode.DRIVING, false, TourSource.FIRST, TourDestination.LAST,
                )
            },
        """/v1/routes/optimize {"waypoints":[$herePoint,$therePoint],"before":[[0,1]]}""" to {
            optimize(listOf(bamako, badalabougou), before = listOf(0 to 1))
        },
        """/v1/routes/optimize/fleet {"vehicles":[{"id":"v","start":$herePoint,"end":$therePoint,"openEnd":true,""" +
            """"capacity":5.0,"maxStops":3,"availableFrom":"2026-01-01T09:00:00Z","availableUntil":"2026-01-01T09:00:00Z"}],""" +
            """"stops":[{"id":"s","latitude":12.65,"longitude":-7.98,"demand":2.0,"serviceSeconds":300,""" +
            """"notBefore":"2026-01-01T09:00:00Z","notAfter":"2026-01-01T09:00:00Z"}],"mode":"driving",""" +
            """"departureTime":"2026-01-01T09:00:00Z","balance":true,"geometry":false}""" to {
                optimizeFleet(
                    listOf(FleetVehicle("v", bamako, badalabougou, true, 5.0, 3, nine, nine)),
                    listOf(FleetStop("s", badalabougou, 2.0, 5.minutes, nine, nine)),
                    TransportMode.DRIVING,
                    nine,
                    balance = true,
                    geometry = false,
                )
            },
    )

    /** What is sent matters here, not what is answered. */
    private fun check(vararg calls: Pair<String, suspend OamClient.() -> Unit>) = runBlocking {
        FakeApi().use { api ->
            for ((expected, call) in calls) {
                api.answer("{}", 400)
                try {
                    api.client().call()
                } catch (_: OamApiException) {
                    // Refused on purpose.
                }
                val request = api.taken()
                val body = request.body?.utf8().orEmpty()
                assertEquals(expected, "${request.readable} $body".trim())
                assertEquals(if (body.isEmpty()) "GET" else "POST", request.method)
            }
        }
    }

    @Test
    fun `has every method of the TypeScript client`() {
        val source = File(System.getProperty("oam.client.ts")).readText()
        val body = source.substringAfter("export class OamClient {").substringBefore("\n}\n")
        val expected = Regex("""^  (?!private |constructor|readonly )(?:async )?(\w+)(?:<[^>]*>)?\(""", RegexOption.MULTILINE)
            .findAll(body).map { it.groupValues[1] }.toSet()
        assertTrue(expected.size > 40, "The TypeScript client could not be read: $expected")

        val actual = OamClient::class.java.declaredMethods
            .filter { Modifier.isPublic(it.modifiers) && !it.isSynthetic }.map { it.name }.toSet()
        assertEquals(emptySet(), expected - actual, "Missing in Kotlin")
        val properties = setOf("getBaseUrl", "getApiKey", "getTimeout-UwyO8pc", "getMaxRetries")
        assertEquals(emptySet(), actual - expected - properties, "Unknown in TypeScript")
    }
}
