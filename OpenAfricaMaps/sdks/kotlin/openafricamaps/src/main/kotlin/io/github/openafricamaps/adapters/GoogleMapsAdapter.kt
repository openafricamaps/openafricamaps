package io.github.openafricamaps.adapters

import io.github.openafricamaps.GeoPoint
import io.github.openafricamaps.OamClient
import io.github.openafricamaps.Place
import io.github.openafricamaps.TransportMode
import io.github.openafricamaps.jsonOf
import java.util.Locale
import kotlin.math.roundToInt
import kotlin.math.roundToLong
import kotlin.time.Instant
import kotlinx.serialization.json.JsonObject

/**
 * Answers with the JSON of the Google Maps web services, for an app that
 * already reads it: replace the HTTP call, keep the rest.
 *
 * ```kotlin
 * val google = GoogleMapsAdapter(oam)
 * val json = google.directions(origin = from, destination = to)
 * ```
 *
 * It holds the common fields, not every one of the original services.
 */
public class GoogleMapsAdapter(private val client: OamClient) {
    public suspend fun geocode(address: String, region: String? = null, language: String? = null): JsonObject {
        val found = client.geocode(address, country = region, lang = baseLanguage(language)).data
        return results(
            found.located { item, point ->
                jsonOf(
                    "formatted_address" to item.label,
                    "place_id" to item.id,
                    "geometry" to jsonOf("location" to latLng(point)),
                    "plus_code" to if (item.type == "plus_code") jsonOf("global_code" to item.name) else null,
                )
            },
        )
    }

    public suspend fun reverseGeocode(latlng: GeoPoint, language: String? = null): JsonObject {
        val place = client.reverse(latlng, lang = baseLanguage(language)).data
        return results(
            listOf(
                jsonOf(
                    "formatted_address" to place.humanAddress,
                    "geometry" to jsonOf("location" to latLng(latlng)),
                    "plus_code" to jsonOf("global_code" to place.plusCode.global),
                ),
            ),
        )
    }

    /** Suggestions while typing, as Places Autocomplete returns them. */
    public suspend fun placeAutocomplete(
        input: String,
        location: GeoPoint? = null,
        region: String? = null,
        language: String? = null,
    ): JsonObject {
        val found =
            client.autocomplete(input, country = region, at = location, lang = baseLanguage(language)).data
        return jsonOf(
            "status" to status(found),
            "predictions" to found.map { item ->
                jsonOf(
                    "description" to item.label,
                    "place_id" to item.id,
                    "matched_substrings" to item.matchedSubstrings.map {
                        jsonOf("offset" to it.offset, "length" to it.length)
                    },
                    "structured_formatting" to jsonOf(
                        "main_text" to item.name,
                        "secondary_text" to item.label.removePrefix(item.name).trimStart(',', ' '),
                    ),
                )
            },
        )
    }

    /** [type] is a category of `client.categories()`, e.g. `pharmacie`. */
    public suspend fun nearbySearch(
        location: GeoPoint,
        radius: Int? = null,
        type: String? = null,
        keyword: String? = null,
        openNow: Boolean? = null,
    ): JsonObject {
        val found =
            client.places(near = location, radiusMeters = radius, category = type, q = keyword, openNow = openNow)
        return results(found.data.map { JsonObject(place(it)) })
    }

    public suspend fun placeDetails(placeId: String): JsonObject {
        val place = client.place(placeId).data
        val contact =
            jsonOf("formatted_phone_number" to place.contact.phone, "website" to place.contact.website)
        return jsonOf("status" to "OK", "result" to JsonObject(place(place) + contact))
    }

    /** Shape of the Google Address Validation API, reduced to what is known. */
    public suspend fun validateAddress(addressLines: List<String>, regionCode: String? = null): JsonObject {
        val checked = client.validateAddress(addressLines.joinToString(", "), country = regionCode).data
        fun has(status: String) = checked.parts.any { it.status == status }
        return jsonOf(
            "result" to jsonOf(
                "verdict" to jsonOf(
                    "addressComplete" to (checked.verdict == "CONFIRMED"),
                    "hasUnconfirmedComponents" to (has("NOT_FOUND") || has("AMBIGUOUS")),
                    "hasReplacedComponents" to has("CORRECTED"),
                ),
                "address" to jsonOf("formattedAddress" to checked.suggestedAddress),
                "geocode" to checked.location?.let {
                    jsonOf("location" to it, "plusCode" to jsonOf("globalCode" to checked.place?.plusCode?.global))
                },
            ),
        )
    }

    /** Summer time is included in `rawOffset`: it is not told apart. */
    public suspend fun timezone(
        location: GeoPoint,
        timestamp: Instant? = null,
        language: String? = null,
    ): JsonObject {
        val zone = client.timeZone(location, time = timestamp, lang = baseLanguage(language)).data
        return jsonOf(
            "status" to "OK",
            "timeZoneId" to zone.timeZone,
            "timeZoneName" to zone.name,
            "rawOffset" to zone.utcOffsetMinutes * 60,
            "dstOffset" to 0,
        )
    }

    /** [mode]: `driving`, `walking`, `bicycling`, or `motorcycle`, which Google calls TWO_WHEELER. */
    public suspend fun directions(
        origin: GeoPoint,
        destination: GeoPoint,
        mode: String = "driving",
        language: String? = null,
    ): JsonObject {
        val answer = client.navigation(origin, destination, mode = mode(mode), lang = baseLanguage(language))
        return jsonOf(
            "status" to status(answer.data.routes),
            "routes" to answer.data.routes.map { route ->
                jsonOf(
                    // Says when a motorcycle route was computed for a car.
                    "warnings" to listOfNotNull(answer.meta.modeFallback?.message),
                    "legs" to route.legs.map { leg ->
                        jsonOf(
                            "distance" to distance(leg.distanceMeters),
                            "duration" to duration(leg.durationSeconds),
                            "steps" to leg.maneuvers.map { step ->
                                jsonOf(
                                    "html_instructions" to (step.instruction ?: step.type),
                                    "distance" to distance(step.distanceMeters),
                                    "duration" to duration(step.durationSeconds),
                                    "start_location" to step.location?.let(::latLng),
                                )
                            },
                        )
                    },
                    "overview_polyline" to jsonOf("points" to encodePolyline(route.points)),
                )
            },
        )
    }

    public suspend fun distanceMatrix(
        origins: List<GeoPoint>,
        destinations: List<GeoPoint>,
        mode: String = "driving",
    ): JsonObject {
        val matrix = client.matrix(origins, destinations, mode = mode(mode)).data
        return jsonOf(
            "status" to "OK",
            "rows" to matrix.durations.mapIndexed { i, row ->
                jsonOf(
                    "elements" to row.mapIndexed { j, seconds ->
                        jsonOf(
                            "status" to if (seconds == null) "ZERO_RESULTS" else "OK",
                            "duration" to seconds?.let(::duration),
                            "distance" to matrix.distances.getOrNull(i)?.getOrNull(j)?.let(::distance),
                        )
                    },
                )
            },
        )
    }

    public fun staticMapUrl(
        center: GeoPoint,
        zoom: Double? = null,
        size: String? = null,
        markers: List<String> = emptyList(),
    ): String = client.staticMapUrl(center, zoom = zoom, size = size, markers = markers)
}

/** The compressed text Google uses for a line, at 5 decimals. */
public fun encodePolyline(points: List<GeoPoint>): String = buildString {
    fun write(change: Long) {
        var value = if (change < 0) (change shl 1).inv() else change shl 1
        while (value >= 0x20) {
            append(((0x20L or (value and 0x1f)) + 63).toInt().toChar())
            value = value shr 5
        }
        append((value + 63).toInt().toChar())
    }

    var latitude = 0L
    var longitude = 0L
    for (point in points) {
        val lat = (point.latitude * 1e5).roundToLong()
        val lng = (point.longitude * 1e5).roundToLong()
        write(lat - latitude)
        write(lng - longitude)
        latitude = lat
        longitude = lng
    }
}

private fun status(found: List<*>) = if (found.isEmpty()) "ZERO_RESULTS" else "OK"

private fun results(found: List<JsonObject>) = jsonOf("status" to status(found), "results" to found)

private fun latLng(point: GeoPoint) = jsonOf("lat" to point.latitude, "lng" to point.longitude)

private fun distance(meters: Double) =
    jsonOf("value" to meters.roundToInt(), "text" to String.format(Locale.ROOT, "%.1f km", meters / 1000))

private fun duration(seconds: Double) =
    jsonOf("value" to seconds.roundToInt(), "text" to "${(seconds / 60).roundToInt()} mins")

private fun place(place: Place) = jsonOf(
    "place_id" to place.id,
    "name" to place.name,
    "vicinity" to (place.address ?: place.geo.locality?.name),
    "types" to listOfNotNull(place.category?.slug),
    "geometry" to jsonOf("location" to latLng(place.location)),
    "opening_hours" to place.isOpenNow?.let { jsonOf("open_now" to it) },
)

private fun mode(mode: String) = when (mode.lowercase()) {
    "walking", "walk" -> TransportMode.WALKING
    "bicycling", "bicycle" -> TransportMode.CYCLING
    "motorcycle", "two_wheeler" -> TransportMode.MOTORCYCLE
    else -> TransportMode.DRIVING
}
