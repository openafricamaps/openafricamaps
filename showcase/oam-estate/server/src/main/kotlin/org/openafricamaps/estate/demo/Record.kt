package org.openafricamaps.estate.demo

import io.github.openafricamaps.GeoPoint
import io.github.openafricamaps.OamClient
import io.github.openafricamaps.distanceMeters
import java.io.File
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.random.Random
import kotlin.time.Duration.Companion.milliseconds
import kotlinx.coroutines.delay
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import org.openafricamaps.estate.core.Config
import org.openafricamaps.estate.maps.Around
import org.openafricamaps.estate.maps.Maps
import org.openafricamaps.estate.maps.MapsUnavailable
import org.openafricamaps.estate.maps.OamMaps
import org.openafricamaps.estate.maps.Point
import org.openafricamaps.estate.maps.Shape
import org.openafricamaps.estate.maps.Spot
import org.openafricamaps.estate.maps.Trip

@Serializable
class DemoPlaces(val recordedOn: String, val spots: List<DemoSpot>, val boundaries: List<DemoBoundary>)

@Serializable
class DemoSpot(val point: Point, val spot: Spot)

@Serializable
class DemoBoundary(val id: String, val approximate: Boolean, val polygons: List<List<List<Point>>>)

/** Quartier, et combien d'annonces y inventer. */
private val QUARTERS = mapOf(
    "Badalabougou" to 9, "ACI 2000" to 8, "Hippodrome I" to 5, "Hamdallaye" to 5, "Kalaban Coura Aci" to 6, "Faladie Sema" to 4, "Missira" to 3,
    "Baco-Djicoroni ACI" to 4, "Quartier Mali" to 4, "Niamakoro" to 4, "Korofina" to 3, "Sogoniko" to 3, "Niaréla" to 3, "Garantiguibougou" to 2,
)

/** De vrais bords de rue et leurs vrais noms : la démonstration s'installe ensuite sans réseau. */
suspend fun record(config: Config): String {
    val oam = OamClient(config.mapsUrl, config.mapsKey)
    val maps = OamMaps(oam)
    val random = Random(4500)
    val spots = mutableListOf<DemoSpot>()
    for ((name, wanted) in QUARTERS) {
        val center = oam.localities(country = "ml", q = name, limit = 200).data
            .first { it.name.equals(name, ignoreCase = true) && distanceMeters(it.location!!, GeoPoint(12.62, -7.99)) < 15_000 }.location!!
        val found = mutableListOf<DemoSpot>()
        repeat(80) {
            if (found.size == wanted) return@repeat
            delay(220.milliseconds) // Le serveur accepte 600 demandes par minute.
            val meters = 60 + 520 * sqrt(random.nextDouble())
            val angle = random.nextDouble() * 2 * PI
            val near = GeoPoint(
                center.latitude + meters * cos(angle) / 111_195,
                center.longitude + meters * sin(angle) / (111_195 * cos(center.latitude * PI / 180)),
            )
            // Au bord d'une rue connue, pas dans le fleuve.
            val road = oam.nearest(near, number = 1).data.points.firstOrNull() ?: return@repeat
            if (road.distanceMeters > 60 || found.any { distanceMeters(it.point.let { p -> GeoPoint(p.latitude, p.longitude) }, road.location) < 90 }) return@repeat
            val point = Point(road.location.latitude + 0.00009, road.location.longitude + 0.00006)
            val spot = maps.describe(point)
            if (spot.locality.equals(name, ignoreCase = true)) found += DemoSpot(point, spot)
        }
        println("$name : ${found.size} sur $wanted")
        spots += found
    }
    val boundaries = spots.map { it.spot }.distinctBy { it.localityId }.mapNotNull { spot ->
        maps.boundary(spot.localityId!!, spot.locality!!, spot.country)?.let { DemoBoundary(spot.localityId, it.approximate, it.polygons) }
    }
    val file = File("src/main/resources/demo/places.json")
    file.parentFile.mkdirs()
    file.writeText(Json.encodeToString(DemoPlaces(java.time.LocalDate.now().toString(), spots, boundaries)) + "\n")
    return "${spots.size} positions et ${boundaries.size} contours écrits dans $file"
}

/** La carte de la démonstration : ce qui a été enregistré, rien d'autre. */
class RecordedMaps(private val places: DemoPlaces) : Maps {
    override suspend fun describe(point: Point): Spot =
        places.spots.minBy { (it.point.latitude - point.latitude).let { d -> d * d } + (it.point.longitude - point.longitude).let { d -> d * d } }.spot

    override suspend fun boundary(id: String, name: String, country: String): Shape? =
        places.boundaries.find { it.id == id }?.let { Shape(it.polygons, it.approximate) }

    override suspend fun reach(from: Point, minutes: Int, mode: Maps.Mode): Shape? = throw MapsUnavailable("Pas dans la démonstration")

    override suspend fun trip(from: Point, to: Point, mode: Maps.Mode): Trip? = throw MapsUnavailable("Pas dans la démonstration")

    override suspend fun around(point: Point): List<Around> = throw MapsUnavailable("Pas dans la démonstration")
}
