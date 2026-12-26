package io.github.openafricamaps.android

import io.github.openafricamaps.OamClient
import java.io.File
import kotlin.test.assertEquals
import kotlin.test.assertTrue
import kotlinx.coroutines.runBlocking
import org.junit.Assume.assumeTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

/** A real pack, when `OAM_URL` is set (and `OAM_KEY` if the server wants one). */
class OfflineLiveTest {
    @get:Rule
    val folder = TemporaryFolder()

    @Test
    fun `downloads a pack and searches it`() = runBlocking {
        val address = System.getenv("OAM_URL").orEmpty()
        assumeTrue("OAM_URL is not set", address.isNotEmpty())
        val client = OamClient(address, System.getenv("OAM_KEY"))
        val pack = client.offlinePacks().data.minByOrNull { it.sizeBytes }
        assumeTrue("This server has no pack", pack != null)

        OfflineMaps(client, folder.root).download(pack!!).use { area ->
            // The links of the credits stay; nothing the map would load may.
            val style = area.style(OamMapTheme.DARK)
            assertTrue("/v1/" !in style && "/static/" !in style)
            assertTrue("OpenStreetMap" in style)
            assertEquals(pack.sizeBytes, File(folder.root, "openafricamaps/packs/${pack.id}/map.pmtiles").length())
            if (pack.search == null) return@use
            val near = area.nearby(pack.bbox.center, radiusMeters = 20_000)
            assertTrue(near.isNotEmpty())
            assertEquals(near.sortedBy { it.distanceMeters }, near)
            assertTrue(area.search(near.first().name).any { it.name == near.first().name })
        }
    }
}
