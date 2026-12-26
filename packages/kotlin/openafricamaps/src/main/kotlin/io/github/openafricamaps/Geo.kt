package io.github.openafricamaps

import java.math.BigDecimal
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.hypot
import kotlinx.serialization.KSerializer
import kotlinx.serialization.Serializable
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.builtins.serializer
import kotlinx.serialization.descriptors.SerialDescriptor
import kotlinx.serialization.encoding.Decoder
import kotlinx.serialization.encoding.Encoder

/** A position in degrees. */
@Serializable
public data class GeoPoint(val latitude: Double, val longitude: Double) {
    public val isValid: Boolean
        get() = latitude.isFinite() && longitude.isFinite() && abs(latitude) <= 90 && abs(longitude) <= 180

    /** `latitude,longitude`, as the API reads it. */
    override fun toString(): String = "${plain(latitude)},${plain(longitude)}"
}

/** Rectangle on the map, in degrees. GeoJSON order: longitude first. */
@Serializable(GeoBoundsSerializer::class)
public data class GeoBounds(val west: Double, val south: Double, val east: Double, val north: Double) {
    public val center: GeoPoint get() = GeoPoint((south + north) / 2, (west + east) / 2)

    public operator fun contains(point: GeoPoint): Boolean =
        point.longitude in west..east && point.latitude in south..north

    override fun toString(): String = listOf(west, south, east, north).joinToString(",", transform = ::plain)

    public companion object {
        /** The smallest rectangle around [points], which must not be empty. */
        public fun around(points: Collection<GeoPoint>): GeoBounds = GeoBounds(
            west = points.minOf { it.longitude },
            south = points.minOf { it.latitude },
            east = points.maxOf { it.longitude },
            north = points.maxOf { it.latitude },
        )
    }
}

/** A zone: its outline, then its holes. The rings may be left open. */
public data class GeoPolygon(val outline: List<GeoPoint>, val holes: List<List<GeoPoint>> = emptyList()) {
    public val rings: List<List<GeoPoint>> get() = listOf(outline) + holes
}

/** Without an exponent: `0.0005`, where Kotlin writes `5.0E-4`. */
internal fun plain(value: Double): String =
    if (value.isFinite()) {
        BigDecimal(value.toString()).stripTrailingZeros().toPlainString()
    } else {
        value.toString()
    }

private val numbers = ListSerializer(Double.serializer())

internal object GeoBoundsSerializer : KSerializer<GeoBounds> {
    override val descriptor: SerialDescriptor = SerialDescriptor("GeoBounds", numbers.descriptor)

    override fun serialize(encoder: Encoder, value: GeoBounds) =
        encoder.encodeSerializableValue(numbers, listOf(value.west, value.south, value.east, value.north))

    override fun deserialize(decoder: Decoder): GeoBounds {
        val (west, south, east, north) = decoder.decodeSerializableValue(numbers)
        return GeoBounds(west, south, east, north)
    }
}

// ── Measuring ───────────────────────────────────────────────────────────────

private const val METERS_PER_DEGREE = 111_195

internal class Offset(val x: Double, val y: Double)

/** Local plane in metres: exact enough at the scale of a street. */
internal fun offsetMeters(from: GeoPoint, to: GeoPoint): Offset {
    val midLatitude = (from.latitude + to.latitude) / 2 * (PI / 180)
    return Offset(
        x = (to.longitude - from.longitude) * METERS_PER_DEGREE * cos(midLatitude),
        y = (to.latitude - from.latitude) * METERS_PER_DEGREE,
    )
}

/** Metres in a straight line, for points of the same city. */
public fun distanceMeters(a: GeoPoint, b: GeoPoint): Double = offsetMeters(a, b).let { hypot(it.x, it.y) }

/** Degrees clockwise from north. */
internal fun bearingDegrees(a: GeoPoint, b: GeoPoint): Double =
    offsetMeters(a, b).let { (atan2(it.x, it.y) * 180 / PI + 360) % 360 }

internal fun angleBetween(a: Double, b: Double): Double {
    val gap = abs(a - b) % 360
    return if (gap > 180) 360 - gap else gap
}

internal fun interpolate(a: GeoPoint, b: GeoPoint, t: Double) = GeoPoint(
    a.latitude + t * (b.latitude - a.latitude),
    a.longitude + t * (b.longitude - a.longitude),
)
