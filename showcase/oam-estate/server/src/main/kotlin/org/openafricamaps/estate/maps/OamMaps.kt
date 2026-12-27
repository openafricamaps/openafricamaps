package org.openafricamaps.estate.maps

import io.github.openafricamaps.GeoPoint
import io.github.openafricamaps.GeoPolygon
import io.github.openafricamaps.OamApiException
import io.github.openafricamaps.OamClient
import io.github.openafricamaps.TransportMode
import java.io.IOException
import java.text.Normalizer
import kotlin.math.roundToInt
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope

/** OpenAfricaMaps, par son SDK Kotlin officiel. */
class OamMaps(private val oam: OamClient) : Maps {
    override suspend fun describe(point: Point): Spot = ask {
        val found = oam.reverse(point.geo(), lang = "fr").data
        // Sous vingt mètres, le « repère » est souvent le lieu où l'on est : on donne son nom seul.
        val landmark = found.landmark?.let {
            val meters = it.distanceMeters.roundToInt()
            if (meters < 20) it.name else "À ${roundMeters(meters)} ${side(it.direction)} de ${it.name}".replace("  ", " ")
        }
        Spot(
            localityId = found.locality?.id,
            locality = found.locality?.name,
            area = found.breadcrumb.firstOrNull()?.name ?: found.country.name,
            country = found.country.code,
            landmark = landmark.orEmpty(),
            plusCode = found.plusCode.global,
        )
    }

    /**
     * Le SDK n'a pas de `locality(id)`. La recherche par nom range d'abord des noms
     * voisins, et n'a pas de page suivante : on demande large, puis on cherche l'identifiant.
     */
    override suspend fun boundary(id: String, name: String, country: String): Shape? = ask {
        val found = oam.localities(country = country, q = name, limit = 200, geometry = true).data.find { it.id == id }
        found?.boundary?.takeIf { it.isNotEmpty() }?.let { Shape(it.map(::rings), found.boundaryIsApproximate) }
    }

    override suspend fun reach(from: Point, minutes: Int, mode: Maps.Mode): Shape? = ask {
        val answer = oam.isochrone(from.geo(), listOf(minutes), TransportMode.valueOf(mode.name))
        val polygon = answer.data.firstOrNull { it.reachable }?.polygon
        polygon?.let { Shape(listOf(rings(it)), answer.meta.approximate == true) }
    }

    override suspend fun around(point: Point): List<Around> = ask {
        coroutineScope {
            val counts = async {
                oam.aggregatePlaces(point.geo(), RADIUS, CATEGORIES).data.categories.associate { it.slug to it.count }
            }
            val nearest = CATEGORIES.map { slug ->
                async { oam.places(near = point.geo(), radiusMeters = RADIUS, category = slug, limit = 1).data.firstOrNull() }
            }.awaitAll()
            CATEGORIES.zip(nearest).mapNotNull { (slug, place) ->
                val count = counts.await()[slug] ?: 0
                if (count == 0) null else Around(slug, count, place?.name, place?.distanceMeters?.roundToInt())
            }
        }
    }

    override suspend fun trip(from: Point, to: Point, mode: Maps.Mode): Trip? = ask {
        val route = oam.directions(from.geo(), to.geo(), mode = TransportMode.valueOf(mode.name)).data.routes.firstOrNull()
        route?.let { Trip((it.durationSeconds / 60).roundToInt().coerceAtLeast(1), it.distanceMeters.roundToInt(), it.points.map { p -> Point(p.latitude, p.longitude) }) }
    }

    private suspend fun <T> ask(block: suspend () -> T): T = try {
        block()
    } catch (error: OamApiException) {
        throw MapsUnavailable("OpenAfricaMaps refuse : ${error.code}", error)
    } catch (error: IOException) {
        throw MapsUnavailable("OpenAfricaMaps ne répond pas", error)
    }

    companion object {
        const val RADIUS = 1000

        /** Ce qu'on demande avant de s'installer. Les noms français sont dans l'application. */
        val CATEGORIES = listOf("education-ecole", "marche-commerce", "sante-clinique", "pharmacie", "lieu-de-culte", "station-service")

        private fun Point.geo() = GeoPoint(latitude, longitude)

        private fun rings(polygon: GeoPolygon) = polygon.rings.map { ring -> ring.map { Point(it.latitude, it.longitude) } }

        private fun roundMeters(meters: Int) = if (meters < 100) "${meters / 10 * 10} m" else "${(meters + 25) / 50 * 50} m"

        private fun side(direction: String?) = when (direction) {
            "N" -> "au nord"
            "NE" -> "au nord-est"
            "E" -> "à l'est"
            "SE" -> "au sud-est"
            "S" -> "au sud"
            "SW" -> "au sud-ouest"
            "W" -> "à l'ouest"
            "NW" -> "au nord-ouest"
            else -> ""
        }
    }
}

fun plain(text: String): String =
    Normalizer.normalize(text.lowercase(), Normalizer.Form.NFD).replace(Regex("\\p{M}+"), "").replace(Regex("[^a-z0-9]+"), " ").trim()
