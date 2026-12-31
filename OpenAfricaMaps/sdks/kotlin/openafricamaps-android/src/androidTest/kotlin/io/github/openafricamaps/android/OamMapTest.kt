package io.github.openafricamaps.android

import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.test.ext.junit.runners.AndroidJUnit4
import io.github.openafricamaps.GeoPoint
import io.github.openafricamaps.OamClient
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertTrue
import kotlin.time.Duration
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.maplibre.android.maps.MapLibreMap
import org.maplibre.android.style.sources.GeoJsonSource

/** The real map engine, on a device or an emulator. Needs no network. */
@RunWith(AndroidJUnit4::class)
class OamMapTest {
    @get:Rule
    val compose = createComposeRule()

    private val center = GeoPoint(12.6392, -8.0028)
    private val other = GeoPoint(12.65, -7.98)
    private val client = OamClient("https://maps.invalid")

    private fun style(color: String) =
        """{"version":8,"sources":{},"layers":[{"id":"background","type":"background",
          "paint":{"background-color":"$color"}}]}"""

    private fun MapLibreMap.ownLayers() = style?.layers.orEmpty().count { it.id.startsWith("oam-sdk-") }

    @Test
    fun drawsMovesAndCloses() {
        var ready = 0
        var controller: OamMapController? = null
        var tapped: String? = null
        var shown by mutableStateOf(true)
        var theme by mutableStateOf(OamMapTheme.LIGHT)
        val markers = mutableStateListOf(OamMarker("a", center))
        compose.setContent {
            if (shown) {
                OamMap(
                    client,
                    center,
                    Modifier.fillMaxSize(),
                    theme = theme,
                    style = style(if (theme.isDark) "#000000" else "#ffffff"),
                    markers = markers,
                    lines = listOf(OamLine("route", listOf(center, other)), OamLine("short", listOf(center))),
                    position = center,
                    onReady = {
                        ready++
                        controller = it
                    },
                    onMarkerTap = { tapped = it.id },
                )
            }
        }
        compose.waitUntil(30_000) { controller != null }
        val camera = assertNotNull(controller)
        val map = camera.maplibre
        compose.runOnIdle { assertEquals(10, map.ownLayers()) }
        waitForMarker(map, "a")

        markers[0] = OamMarker("b", center, icon = OamIcon.Shop)
        waitForMarker(map, "b")

        theme = OamMapTheme.DARK
        compose.waitUntil(30_000) { compose.runOnUiThread { map.ownLayers() == 10 } }
        waitForMarker(map, "b")
        compose.runOnUiThread { assertNotNull(map.style?.getImage("oam-sdk-icon-shop")) }
        assertEquals(1, ready)
        assertEquals(null, tapped)

        compose.runOnUiThread {
            camera.fit(listOf(center, other), duration = Duration.ZERO)
            val bounds = assertNotNull(camera.visibleBounds())
            assertTrue(center in bounds && other in bounds)
        }

        shown = false
        compose.waitForIdle()
        compose.runOnUiThread {
            camera.moveTo(center)
            assertEquals(null, camera.visibleBounds())
        }
    }

    private fun waitForMarker(map: MapLibreMap, id: String) = compose.waitUntil(30_000) {
        compose.runOnUiThread {
            map.style?.getSourceAs<GeoJsonSource>("oam-sdk-markers")
                ?.querySourceFeatures(null)
                ?.any { it.getStringProperty("id") == id } == true
        }
    }
}
