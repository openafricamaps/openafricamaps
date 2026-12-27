package org.openafricamaps.estate

import io.github.openafricamaps.OamClient
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlinx.coroutines.runBlocking
import org.junit.jupiter.api.Tag
import org.openafricamaps.estate.maps.Maps
import org.openafricamaps.estate.maps.MapsUnavailable
import org.openafricamaps.estate.maps.OamMaps

/** Contre un vrai serveur OpenAfricaMaps qui contient le Mali : `./gradlew test -Plive`. */
@Tag("live")
class LiveMapsTest {
    private val url = System.getenv("OAM_URL") ?: "http://127.0.0.1:3005/v1"
    private val maps = OamMaps(OamClient(url, System.getenv("OAM_API_KEY")))

    @Test
    fun `un point a un quartier, un repere et un Plus Code`() = runBlocking {
        val spot = maps.describe(HILL)
        assertEquals("Bamako", spot.area)
        assertEquals("ML", spot.country)
        assertEquals("Badalabougou", spot.locality)
        assertTrue(spot.plusCode.startsWith("7C4J"), spot.plusCode)
        assertTrue(spot.landmark.isNotEmpty())
    }

    @Test
    fun `un quartier a un contour malgre la recherche approximative`() = runBlocking {
        val spot = maps.describe(HILL)
        val shape = assertNotNull(maps.boundary(spot.localityId!!, spot.locality!!, spot.country))
        assertTrue(shape.polygons[0][0].size > 3)
        assertNull(maps.boundary("00000000-0000-0000-0000-000000000000", "Badalabougou", "ML"))
    }

    @Test
    fun `plus de temps, plus loin`() = runBlocking {
        fun width(shape: org.openafricamaps.estate.maps.Shape?) = shape!!.polygons.flatten().flatten().let { ring -> ring.maxOf { it.longitude } - ring.minOf { it.longitude } }
        assertTrue(width(maps.reach(MARKET, 20, Maps.Mode.MOTORCYCLE)) > width(maps.reach(MARKET, 5, Maps.Mode.MOTORCYCLE)))
    }

    @Test
    fun `un trajet traverse le fleuve par un pont`() = runBlocking {
        val trip = assertNotNull(maps.trip(MARKET, HILL, Maps.Mode.MOTORCYCLE))
        assertTrue(trip.meters in 2_300..9_000, "${trip.meters} m")
        assertTrue(trip.line.size > 10 && trip.minutes in 3..30)
    }

    @Test
    fun `des ecoles et des marches autour`() = runBlocking {
        val around = maps.around(HILL)
        assertTrue(around.any { it.category == "education-ecole" && it.count > 0 && it.nearest != null && it.meters!! <= OamMaps.RADIUS }, around.toString())
    }

    @Test
    fun `un serveur absent se dit`(): Unit = runBlocking {
        assertFailsWith<MapsUnavailable> { OamMaps(OamClient("http://127.0.0.1:9", maxRetries = 0)).describe(HILL) }
    }
}
