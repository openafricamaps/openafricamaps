package io.github.openafricamaps

import io.github.openafricamaps.adapters.GoogleMapsAdapter
import io.github.openafricamaps.adapters.MapboxAdapter
import io.github.openafricamaps.adapters.encodePolyline
import kotlin.test.AfterTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject

class AdaptersTest {
    private val api = FakeApi()
    private val google = GoogleMapsAdapter(api.client())
    private val mapbox = MapboxAdapter(api.client())

    @AfterTest
    fun close() = api.close()

    private val trip =
        """{"engine":"osrm","routes":[{"distanceMeters":1234,"durationSeconds":90,
          "geometry":{"type":"LineString","coordinates":[[-120.2,38.5],[-120.95,40.7]]},
          "legs":[{"distanceMeters":1234,"durationSeconds":90,"maneuvers":[{"type":"turn","modifier":"slight left",
            "streetName":"Rue 14","distanceMeters":1234,"durationSeconds":90,"importance":"normal",
            "location":{"latitude":38.5,"longitude":-120.2},"instruction":"Tourne"}]}]}]}"""

    private fun json(text: String): JsonElement = oamJson.parseToJsonElement(text)

    @Test
    fun `writes the line of Google with its published example`() = assertEquals(
        "_p~iF~ps|U_ulLnnqC_mqNvxq`@",
        encodePolyline(listOf(GeoPoint(38.5, -120.2), GeoPoint(40.7, -120.95), GeoPoint(43.252, -126.453))),
    )

    @Test
    fun `answers directions in the shape of Google`() = runBlocking {
        api.answer("""{"data":$trip,"meta":{"modeFallback":{"message":"By car"}}}""")
        assertEquals(
            json(
                """{"status":"OK","routes":[{"warnings":["By car"],"legs":[{
                  "distance":{"value":1234,"text":"1.2 km"},"duration":{"value":90,"text":"2 mins"},
                  "steps":[{"html_instructions":"Tourne","distance":{"value":1234,"text":"1.2 km"},
                    "duration":{"value":90,"text":"2 mins"},"start_location":{"lat":38.5,"lng":-120.2}}]}],
                  "overview_polyline":{"points":"_p~iF~ps|U_ulLnnqC"}}]}""",
            ),
            google.directions(bamako, badalabougou, mode = "TWO_WHEELER", language = "pt-BR"),
        )
        val request = api.taken()
        assertEquals("pt", request.url.queryParameter("language"))
        assertEquals("motorcycle", request.url.queryParameter("mode"))
    }

    @Test
    fun `answers suggestions and searches in the shape of Google`() = runBlocking {
        val street =
            """{"source":"osm","type":"street","id":"w1","name":"Rue 14","displayName":"Rue 14, Hamdallaye, Bamako",
              "location":{"latitude":1,"longitude":2},"matchedSubstrings":[{"offset":0,"length":3}]}"""
        api.data("[$street]")
        assertEquals(
            json(
                """{"status":"OK","predictions":[{"description":"Rue 14, Hamdallaye, Bamako","place_id":"w1",
                  "matched_substrings":[{"offset":0,"length":3}],
                  "structured_formatting":{"main_text":"Rue 14","secondary_text":"Hamdallaye, Bamako"}}]}""",
            ),
            google.placeAutocomplete("rue"),
        )
        // An area without a known centre has no place in an answer of Google.
        api.data("""[{"source":"local","type":"admin_area","id":"1","name":"Kayes","location":null}]""")
        assertEquals(json("""{"status":"ZERO_RESULTS","results":[]}"""), google.geocode("kayes"))

        api.data("""{"id":"n1","name":"A","location":{"latitude":1,"longitude":2},"isOpenNow":true,
          "category":{"id":"1","name":"Banque","slug":"banque","icon":null},"contact":{"phone":"20","website":null}}""")
        assertEquals(
            json(
                """{"status":"OK","result":{"place_id":"n1","name":"A","types":["banque"],
                  "geometry":{"location":{"lat":1.0,"lng":2.0}},"opening_hours":{"open_now":true},
                  "formatted_phone_number":"20"}}""",
            ),
            google.placeDetails("n1"),
        )
    }

    @Test
    fun `answers the other services of Google`() = runBlocking {
        api.data("""{"origins":[],"destinations":[],"durations":[[60,null]],"distances":[[1500,null]],"engine":"osrm"}""")
        assertEquals(
            json(
                """{"status":"OK","rows":[{"elements":[{"status":"OK","duration":{"value":60,"text":"1 mins"},
                  "distance":{"value":1500,"text":"1.5 km"}},{"status":"ZERO_RESULTS"}]}]}""",
            ),
            google.distanceMatrix(listOf(bamako), listOf(badalabougou, bamako)),
        )
        api.data("""{"timeZone":"Africa/Lagos","name":"WAT","utcOffsetMinutes":60,"localTime":"x","country":{"code":"NG","name":"Nigeria"}}""")
        assertEquals("3600", google.timezone(bamako)["rawOffset"].toString())
        api.data(
            """{"verdict":"TO_CONFIRM","confirmedParts":1,"checkedParts":2,"suggestedAddress":"Rue 14",
              "location":null,"parts":[{"text":"a","type":"street","status":"CORRECTED"}]}""",
        )
        assertEquals(
            json(
                """{"result":{"verdict":{"addressComplete":false,"hasUnconfirmedComponents":false,
                  "hasReplacedComponents":true},"address":{"formattedAddress":"Rue 14"}}}""",
            ),
            google.validateAddress(listOf("Rue 14", "Bamako"), "ml"),
        )
        api.taken()
        api.taken()
        assertEquals("Rue 14, Bamako", api.taken().url.queryParameter("address"))
    }

    @Test
    fun `answers in the shape of Mapbox, longitude first`() = runBlocking {
        api.data(trip)
        val route = mapbox.getDirections(listOf(bamako, badalabougou), language = "fr").getValue("routes").jsonArray.single()
        assertEquals("/v1/routes/navigation", api.taken().url.encodedPath)
        assertEquals(
            json("""[[-120.2,38.5],[-120.95,40.7]]"""),
            route.jsonObject.getValue("geometry").jsonObject["coordinates"],
        )
        assertEquals(
            json("""{"type":"turn","modifier":"slight left","instruction":"Tourne","location":[-120.2,38.5]}"""),
            route.jsonObject.getValue("legs").jsonArray[0].jsonObject.getValue("steps").jsonArray[0].jsonObject["maneuver"],
        )

        api.data(trip)
        mapbox.getDirections(listOf(bamako, badalabougou, bamako), language = "fr")
        assertEquals("/v1/routes/directions", api.taken().url.encodedPath)

        api.data("""{"durations":[[60]],"distances":[[1]],"engine":"osrm"}""")
        mapbox.getMatrix(listOf(bamako, badalabougou), sources = listOf(1), destinations = listOf(0))
        assertEquals("/v1/routes/matrix?origins=12.65,-7.98&destinations=12.6392,-8.0028&mode=driving", api.taken().readable)
    }

    @Test
    fun `leaves out what cannot be reached`() = runBlocking {
        api.data(
            """{"type":"FeatureCollection","features":[
              {"type":"Feature","properties":{"minutes":5,"mode":"driving","reachable":false},"geometry":null},
              {"type":"Feature","properties":{"minutes":10,"mode":"driving","reachable":true},
               "geometry":{"type":"Polygon","coordinates":[[[0,0],[1,0],[1,1],[0,0]]]}}]}""",
        )
        assertEquals(
            json(
                """{"type":"FeatureCollection","features":[{"type":"Feature","properties":{"contour":10.0},
                  "geometry":{"type":"Polygon","coordinates":[[[0.0,0.0],[1.0,0.0],[1.0,1.0],[0.0,0.0]]]}}]}""",
            ),
            mapbox.getIsochrone(bamako, listOf(5, 10)),
        )
    }
}
