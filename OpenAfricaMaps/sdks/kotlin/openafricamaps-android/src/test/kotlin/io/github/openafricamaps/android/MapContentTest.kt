package io.github.openafricamaps.android

import androidx.compose.ui.graphics.Color
import io.github.openafricamaps.GeoPoint
import io.github.openafricamaps.GeoPolygon
import kotlin.test.assertEquals
import org.junit.Test

/** What the map engine receives: GeoJSON, longitude first. */
class MapContentTest {
    private val a = GeoPoint(12.5, -8.0)
    private val b = GeoPoint(12.75, -7.5)
    private val c = GeoPoint(13.0, -8.0)

    private fun assertJson(expected: String, actual: String) =
        assertEquals(json.parseToJsonElement(expected), json.parseToJsonElement(actual))

    @Test
    fun `writes markers`() = assertJson(
        """{"type":"FeatureCollection","features":[{"type":"Feature",
          "geometry":{"type":"Point","coordinates":[-8.0,12.5]},
          "properties":{"id":"a","color":"#0a0b0c","radius":8.0,"label":"L'\"école\""}}]}""",
        markersGeoJson(listOf(OamMarker("a", a, "L'\"école\"", Color(0x800A0B0C)))),
    )

    @Test
    fun `writes lines, without those too short to draw`() = assertJson(
        """{"type":"FeatureCollection","features":[{"type":"Feature",
          "geometry":{"type":"LineString","coordinates":[[-8.0,12.5],[-7.5,12.75]]},
          "properties":{"id":"route","color":"#c4502a","width":6.0}}]}""",
        linesGeoJson(listOf(OamLine("route", listOf(a, b)), OamLine("short", listOf(a)))),
    )

    @Test
    fun `closes the rings of the zones`() = assertJson(
        """{"type":"FeatureCollection","features":[{"type":"Feature",
          "geometry":{"type":"Polygon","coordinates":[
            [[-8.0,12.5],[-7.5,12.75],[-8.0,13.0],[-8.0,12.5]],
            [[-8.0,12.5],[-7.5,12.75],[-8.0,13.0],[-8.0,12.5]]]},
          "properties":{"id":"z","color":"#ff0000","opacity":0.5}}]}""",
        zonesGeoJson(
            listOf(
                OamZone("z", GeoPolygon(listOf(a, b, c), listOf(listOf(a, b, c, a))), Color.Red, 0.5f),
                OamZone("empty", GeoPolygon(emptyList())),
            ),
        ),
    )

    @Test
    fun `draws no dot without a position`() {
        assertJson("""{"type":"FeatureCollection","features":[]}""", positionGeoJson(null, Color.Unspecified))
        assertJson(
            """{"type":"FeatureCollection","features":[{"type":"Feature",
              "geometry":{"type":"Point","coordinates":[-8.0,12.5]},
              "properties":{"id":"position","color":"#2563eb"}}]}""",
            positionGeoJson(a, Color(0xFF2563EB)),
        )
    }

    @Test
    fun `names the themes as the API does`() {
        assertEquals(
            listOf("light", "dark", "white", "grayscale", "black"),
            OamMapTheme.entries.map { it.styleId },
        )
        assertEquals(listOf(OamMapTheme.DARK, OamMapTheme.BLACK), OamMapTheme.entries.filter { it.isDark })
    }

    @Test
    fun `writes distances to read at a glance`() = assertEquals(
        listOf("0 m", "80 m", "990 m", "1.0 km", "1.2 km", "10 km", "34 km"),
        listOf(3.0, 84.0, 994.0, 995.0, 1234.0, 9950.0, 34_400.0).map(::formatDistance),
    )
}
