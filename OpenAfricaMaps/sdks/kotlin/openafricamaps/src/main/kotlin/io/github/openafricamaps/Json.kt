package io.github.openafricamaps

import kotlinx.serialization.KSerializer
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.builtins.serializer
import kotlinx.serialization.descriptors.SerialDescriptor
import kotlinx.serialization.encoding.Decoder
import kotlinx.serialization.encoding.Encoder
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonDecoder
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.put

/** A field or a value this version does not know must not break an app already installed. */
internal val oamJson = Json {
    ignoreUnknownKeys = true
    explicitNulls = false
    coerceInputValues = true
}

/** An object without the values that are null. */
internal fun jsonOf(vararg values: Pair<String, Any?>): JsonObject =
    JsonObject(values.filter { it.second != null }.associate { (key, value) -> key to jsonValue(value) })

internal fun jsonValue(value: Any?): JsonElement = when (value) {
    null -> JsonNull
    is JsonElement -> value
    is Boolean -> JsonPrimitive(value)
    is Number -> JsonPrimitive(value)
    is GeoPoint -> jsonOf("latitude" to value.latitude, "longitude" to value.longitude)
    is Iterable<*> -> JsonArray(value.map(::jsonValue))
    else -> JsonPrimitive(value.toString())
}

// ── GeoJSON: longitude first ────────────────────────────────────────────────

internal fun GeoPoint.toLngLat(): List<Double> = listOf(longitude, latitude)

internal fun lineString(points: List<GeoPoint>): JsonObject =
    jsonOf("type" to "LineString", "coordinates" to points.map { it.toLngLat() })

internal fun GeoPolygon.toGeoJson(): JsonObject = jsonOf(
    "type" to "Polygon",
    "coordinates" to rings.map { ring ->
        (if (ring.firstOrNull() == ring.lastOrNull()) ring else ring + ring.first()).map { it.toLngLat() }
    },
)

private fun point(pair: List<Double>) = GeoPoint(latitude = pair[1], longitude = pair[0])

private fun polygon(rings: List<List<List<Double>>>): GeoPolygon {
    val read = rings.map { ring -> ring.map(::point) }
    return GeoPolygon(read.firstOrNull().orEmpty(), read.drop(1))
}

/** The points of a `LineString`. */
internal object LineSerializer : KSerializer<List<GeoPoint>> {
    override val descriptor = SerialDescriptor("LineString", JsonElement.serializer().descriptor)

    override fun deserialize(decoder: Decoder): List<GeoPoint> {
        val coordinates = decoder.geometry()["coordinates"] ?: return emptyList()
        return oamJson.decodeFromJsonElement<List<List<Double>>>(coordinates).map(::point)
    }

    override fun serialize(encoder: Encoder, value: List<GeoPoint>) =
        encoder.encodeSerializableValue(JsonObject.serializer(), lineString(value))
}

/** The polygons of a `Polygon` or of a `MultiPolygon`. */
internal object PolygonsSerializer : KSerializer<List<GeoPolygon>> {
    override val descriptor = SerialDescriptor("Polygons", JsonElement.serializer().descriptor)

    override fun deserialize(decoder: Decoder): List<GeoPolygon> {
        val geometry = decoder.geometry()
        val coordinates = geometry["coordinates"] ?: return emptyList()
        return when ((geometry["type"] as? JsonPrimitive)?.content) {
            "Polygon" -> listOf(polygon(oamJson.decodeFromJsonElement(coordinates)))
            "MultiPolygon" ->
                oamJson.decodeFromJsonElement<List<List<List<List<Double>>>>>(coordinates).map(::polygon)
            else -> emptyList()
        }
    }

    override fun serialize(encoder: Encoder, value: List<GeoPolygon>) = encoder.encodeSerializableValue(
        JsonObject.serializer(),
        buildJsonObject {
            put("type", "MultiPolygon")
            put("coordinates", JsonArray(value.map { it.toGeoJson().getValue("coordinates") }))
        },
    )
}

private fun Decoder.geometry(): JsonObject = (this as JsonDecoder).decodeJsonElement() as? JsonObject ?: JsonObject(emptyMap())

/** Leaves out the modes this version does not know. */
internal object ModesSerializer : KSerializer<List<TransportMode>> {
    private val names = ListSerializer(String.serializer())
    override val descriptor = SerialDescriptor("TransportModes", names.descriptor)

    override fun deserialize(decoder: Decoder): List<TransportMode> =
        decoder.decodeSerializableValue(names).mapNotNull { name ->
            TransportMode.entries.find { it.toString() == name }
        }

    override fun serialize(encoder: Encoder, value: List<TransportMode>) =
        encoder.encodeSerializableValue(names, value.map { it.toString() })
}
