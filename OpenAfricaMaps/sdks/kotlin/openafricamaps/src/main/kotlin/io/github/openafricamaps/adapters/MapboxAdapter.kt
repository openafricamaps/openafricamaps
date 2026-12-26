package io.github.openafricamaps.adapters

import io.github.openafricamaps.GeoPoint
import io.github.openafricamaps.OamClient
import io.github.openafricamaps.Route
import io.github.openafricamaps.TransportMode
import io.github.openafricamaps.jsonOf
import io.github.openafricamaps.lineString
import io.github.openafricamaps.toGeoJson
import io.github.openafricamaps.toLngLat
import kotlinx.serialization.json.JsonObject

/**
 * Answers with the JSON of the Mapbox web services. As there, positions in the
 * answers are `[longitude, latitude]`; the ones you give are [GeoPoint]s.
 *
 * It holds the common fields, not every one of the original services.
 */
public class MapboxAdapter(private val client: OamClient) {
    public suspend fun forwardGeocode(
        query: String,
        country: String? = null,
        proximity: GeoPoint? = null,
        language: String? = null,
        limit: Int? = null,
    ): JsonObject {
        val found =
            client.geocode(query, country = country, at = proximity, lang = baseLanguage(language), limit = limit).data
        return collection(
            found.located { item, point ->
                jsonOf(
                    "type" to "Feature",
                    "place_name" to item.label,
                    "text" to item.name,
                    "center" to point.toLngLat(),
                    "geometry" to pointGeometry(point),
                    "properties" to jsonOf(
                        "source" to item.source,
                        "plus_code" to item.name.takeIf { item.type == "plus_code" },
                    ),
                )
            },
        )
    }

    public suspend fun reverseGeocode(at: GeoPoint, language: String? = null): JsonObject {
        val place = client.reverse(at, lang = baseLanguage(language)).data
        return collection(
            listOf(
                jsonOf(
                    "type" to "Feature",
                    "place_name" to place.humanAddress,
                    "center" to at.toLngLat(),
                    "geometry" to pointGeometry(at),
                    "properties" to jsonOf("resolution" to place.resolution),
                ),
            ),
        )
    }

    /**
     * [profile]: `driving`, `driving-traffic`, `walking` or `cycling`.
     * [language] adds the instructions of the steps; only between two points and
     * without [alternatives].
     */
    public suspend fun getDirections(
        waypoints: List<GeoPoint>,
        profile: String = "driving",
        alternatives: Boolean = false,
        language: String? = null,
    ): JsonObject {
        val lang = baseLanguage(language)
        val from = waypoints.first()
        val to = waypoints.last()
        val answer = if (lang != null && waypoints.size <= 2 && !alternatives) {
            client.navigation(from, to, mode = mode(profile), lang = lang)
        } else {
            client.directions(
                from,
                to,
                via = waypoints.drop(1).dropLast(1),
                mode = mode(profile),
                alternatives = if (alternatives) true else null,
            )
        }
        return jsonOf(
            "code" to "Ok",
            "routes" to answer.data.routes.map { route ->
                val legs = jsonOf(
                    "legs" to route.legs.map { leg ->
                        jsonOf(
                            "distance" to leg.distanceMeters,
                            "duration" to leg.durationSeconds,
                            "steps" to leg.maneuvers.map { step ->
                                jsonOf(
                                    "distance" to step.distanceMeters,
                                    "duration" to step.durationSeconds,
                                    "name" to step.streetName.orEmpty(),
                                    "maneuver" to jsonOf(
                                        "type" to step.type,
                                        "modifier" to step.modifier,
                                        "instruction" to step.instruction,
                                        "location" to step.location?.toLngLat(),
                                    ),
                                )
                            },
                        )
                    },
                )
                JsonObject(trip(route) + legs)
            },
        )
    }

    public suspend fun getIsochrone(
        center: GeoPoint,
        contoursMinutes: List<Int>,
        profile: String = "driving",
    ): JsonObject {
        val zones = client.isochrone(center, contours = contoursMinutes, mode = mode(profile)).data
        return collection(
            zones.mapNotNull { zone ->
                zone.polygon?.let {
                    jsonOf(
                        "type" to "Feature",
                        "properties" to jsonOf("contour" to zone.minutes),
                        "geometry" to it.toGeoJson(),
                    )
                }
            },
        )
    }

    /**
     * Seconds and metres between every pair. [sources] and [destinations] are
     * positions in [coordinates]; all of them when null.
     */
    public suspend fun getMatrix(
        coordinates: List<GeoPoint>,
        sources: List<Int>? = null,
        destinations: List<Int>? = null,
        profile: String = "driving",
    ): JsonObject {
        fun pick(indexes: List<Int>?) = indexes?.map(coordinates::get) ?: coordinates
        val matrix = client.matrix(pick(sources), pick(destinations), mode = mode(profile)).data
        return jsonOf("code" to "Ok", "durations" to matrix.durations, "distances" to matrix.distances)
    }

    /** Best order of the stops, back to the first one unless [roundtrip] is false. */
    public suspend fun getOptimization(
        waypoints: List<GeoPoint>,
        profile: String = "driving",
        roundtrip: Boolean? = null,
    ): JsonObject {
        val tour = client.optimize(waypoints, mode = mode(profile), roundtrip = roundtrip).data
        return jsonOf(
            "code" to "Ok",
            "waypoints" to tour.waypoints.map {
                jsonOf(
                    "waypoint_index" to it.tripIndex,
                    "name" to it.name.orEmpty(),
                    "location" to it.location.toLngLat(),
                )
            },
            "trips" to listOf(trip(tour.route)),
        )
    }
}

private fun mode(profile: String) =
    TransportMode.entries.find { it.toString() == profile } ?: TransportMode.DRIVING

private fun collection(features: List<JsonObject>) =
    jsonOf("type" to "FeatureCollection", "features" to features)

private fun pointGeometry(point: GeoPoint) = jsonOf("type" to "Point", "coordinates" to point.toLngLat())

private fun trip(route: Route) = jsonOf(
    "distance" to route.distanceMeters,
    "duration" to route.durationSeconds,
    "geometry" to lineString(route.points),
)
