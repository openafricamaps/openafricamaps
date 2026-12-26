package io.github.openafricamaps.android

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toArgb
import io.github.openafricamaps.GeoPoint
import io.github.openafricamaps.GeoPolygon
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonObjectBuilder
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/** [WHITE], [GRAYSCALE] and [BLACK] need a Protomaps basemap: see `mapStyles()`. */
public enum class OamMapTheme {
    LIGHT,
    DARK,
    WHITE,
    GRAYSCALE,
    BLACK,
    ;

    public val isDark: Boolean get() = this == DARK || this == BLACK

    /** Id of the style, as the API names it. */
    public val styleId: String get() = name.lowercase()
}

private val terracotta = Color(0xFFC4502A)

/** A point on the map. */
public data class OamMarker(
    /** Unique on the map. */
    val id: String,
    val point: GeoPoint,
    /** Written under the point. */
    val label: String? = null,
    val color: Color = terracotta,
    /** In dp. */
    val radius: Float = 8f,
)

/** A line on the map, such as `Route.points`. */
public data class OamLine(
    val id: String,
    val points: List<GeoPoint>,
    val color: Color = terracotta,
    /** In dp. */
    val width: Float = 6f,
)

/** A filled zone, such as `Isochrone.polygon`. */
public data class OamZone(
    val id: String,
    val polygon: GeoPolygon,
    val color: Color = terracotta,
    val opacity: Float = 0.2f,
)

/** What is drawn over the basemap. */
internal data class MapContent(
    val markers: List<OamMarker> = emptyList(),
    val lines: List<OamLine> = emptyList(),
    val zones: List<OamZone> = emptyList(),
    val position: GeoPoint? = null,
    val positionColor: Color = Color.Unspecified,
)

internal fun markersGeoJson(markers: List<OamMarker>): String = collection(
    markers.map {
        feature(it.id, "Point", lngLat(it.point)) {
            put("color", hex(it.color))
            put("radius", it.radius)
            put("label", it.label.orEmpty())
        }
    },
)

internal fun linesGeoJson(lines: List<OamLine>): String = collection(
    lines.filter { it.points.size > 1 }.map {
        feature(it.id, "LineString", JsonArray(it.points.map(::lngLat))) {
            put("color", hex(it.color))
            put("width", it.width)
        }
    },
)

internal fun zonesGeoJson(zones: List<OamZone>): String = collection(
    zones.filter { it.polygon.outline.size > 2 }.map { zone ->
        val rings = zone.polygon.rings.map { ring ->
            JsonArray((if (ring.first() == ring.last()) ring else ring + ring.first()).map(::lngLat))
        }
        feature(zone.id, "Polygon", JsonArray(rings)) {
            put("color", hex(zone.color))
            put("opacity", zone.opacity)
        }
    },
)

internal fun positionGeoJson(position: GeoPoint?, color: Color): String =
    collection(listOfNotNull(position?.let { feature("position", "Point", lngLat(it)) { put("color", hex(color)) } }))

private fun collection(features: List<JsonObject>) = buildJsonObject {
    put("type", "FeatureCollection")
    put("features", JsonArray(features))
}.toString()

private fun feature(id: String, type: String, coordinates: JsonElement, properties: JsonObjectBuilder.() -> Unit) =
    buildJsonObject {
        put("type", "Feature")
        put(
            "geometry",
            buildJsonObject {
                put("type", type)
                put("coordinates", coordinates)
            },
        )
        put(
            "properties",
            buildJsonObject {
                put("id", id)
                properties()
            },
        )
    }

private fun lngLat(point: GeoPoint) = buildJsonArray {
    add(JsonPrimitive(point.longitude))
    add(JsonPrimitive(point.latitude))
}

internal fun hex(color: Color): String = "#%06x".format(java.util.Locale.ROOT, color.toArgb() and 0xFFFFFF)
