package org.openafricamaps.estate.maps

import kotlinx.serialization.Serializable

@Serializable
data class Point(val latitude: Double, val longitude: Double) {
    val isValid: Boolean get() = latitude in -85.0..85.0 && longitude in -180.0..180.0
}

/** Ce qu'on sait dire d'un point. */
@Serializable
data class Spot(
    val localityId: String?,
    val locality: String?,
    val area: String,
    val country: String,
    /** « À 40 m au nord de la pharmacie du Point G », ou vide. */
    val landmark: String,
    val plusCode: String,
)

/** Des anneaux en longitude, latitude : l'ordre de GeoJSON et de PostGIS. */
class Shape(val polygons: List<List<List<Point>>>, val approximate: Boolean)

@Serializable
data class Around(val category: String, val count: Int, val nearest: String? = null, val meters: Int? = null)

/** Un trajet par la route. */
@Serializable
data class Trip(val minutes: Int, val meters: Int, val line: List<Point>)

/** OpenAfricaMaps n'a pas répondu, ou ne sait pas. La demande peut attendre, l'annonce non. */
class MapsUnavailable(message: String, cause: Throwable? = null) : Exception(message, cause)

/**
 * Tout ce que le serveur demande à une carte. [OamMaps] est le seul fichier
 * qui connaît OpenAfricaMaps.
 */
interface Maps {
    suspend fun describe(point: Point): Spot

    /** Le contour d'un quartier, ou null s'il n'est pas connu. */
    suspend fun boundary(id: String, name: String, country: String): Shape?

    /** Ce qu'on atteint en [minutes]. Null si on n'atteint rien. */
    suspend fun reach(from: Point, minutes: Int, mode: Mode): Shape?

    suspend fun around(point: Point): List<Around>

    /** Null si aucune route ne relie les deux points. */
    suspend fun trip(from: Point, to: Point, mode: Mode): Trip?

    enum class Mode { MOTORCYCLE, DRIVING }
}
