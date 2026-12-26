package io.github.openafricamaps

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.decodeFromJsonElement

/** Every answer of the API: the data, and what the API says about it. */
public class OamResponse<out T>(
    public val data: T,
    public val meta: OamMeta,
    /** Sources to credit wherever the data is shown. */
    public val attribution: List<Attribution>,
    /** Quote it when reporting a problem to the operator of the API. */
    public val requestId: String?,
)

/** What an endpoint says about its answer; each one sets the fields that apply. */
public class OamMeta(
    /** Every field, including those without a property here. */
    public val json: JsonObject,
) {
    private val known = oamJson.decodeFromJsonElement<Known>(json)

    /** Lists: number of items returned. */
    public val count: Int? get() = known.count

    /** Lists: limit applied by the server. */
    public val limit: Int? get() = known.limit

    /** `places()`: pass it as `cursor` to get the next page; null on the last one. */
    public val nextCursor: String? get() = known.nextCursor

    /** `search()`: number of items from each source. */
    public val counts: SearchCounts? get() = known.counts

    /** `autocomplete()`: shorter queries always return an empty list. */
    public val minLength: Int? get() = known.minLength

    /** `placesAlongRoute()`: corridor half-width applied. */
    public val bufferMeters: Double? get() = known.bufferMeters

    /** Batch endpoints. */
    public val total: Int? get() = known.total
    public val succeeded: Int? get() = known.succeeded
    public val failed: Int? get() = known.failed

    /** Routes: null when the requested mode was served. */
    public val modeFallback: ModeFallback? get() = known.modeFallback

    /** `matrix()`: origins × destinations. */
    public val cells: Int? get() = known.cells

    /** `mapMatching()`: a gap between the two means points were discarded. */
    public val submitted: Int? get() = known.submitted
    public val matched: Int? get() = known.matched
    public val confidence: Double? get() = known.confidence

    /** `optimize()`. */
    public val stops: Int? get() = known.stops
    public val roundtrip: Boolean? get() = known.roundtrip

    /** `isochrone()`. */
    public val center: GeoPoint? get() = known.center
    public val mode: TransportMode? get() = known.mode
    public val contours: List<Int> get() = known.contours
    public val approximate: Boolean? get() = known.approximate
    public val engine: String? get() = known.engine

    @Serializable
    private class Known(
        val count: Int? = null,
        val limit: Int? = null,
        val nextCursor: String? = null,
        val counts: SearchCounts? = null,
        val minLength: Int? = null,
        val bufferMeters: Double? = null,
        val total: Int? = null,
        val succeeded: Int? = null,
        val failed: Int? = null,
        val modeFallback: ModeFallback? = null,
        val cells: Int? = null,
        val submitted: Int? = null,
        val matched: Int? = null,
        val confidence: Double? = null,
        val stops: Int? = null,
        val roundtrip: Boolean? = null,
        val center: GeoPoint? = null,
        val mode: TransportMode? = null,
        val contours: List<Int> = emptyList(),
        val approximate: Boolean? = null,
        val engine: String? = null,
    )
}

@Serializable
public data class SearchCounts(val places: Int, val addresses: Int)

/**
 * No engine for the requested mode answered and the result was computed for
 * another one: a truck may be sent on a road it cannot use.
 */
@Serializable
public data class ModeFallback(
    val requested: TransportMode? = null,
    val used: TransportMode? = null,
    val message: String = "",
)

/** A data source to credit wherever the data is shown. */
@Serializable
public data class Attribution(val source: String, val license: String = "", val url: String? = null)

@Serializable
public enum class TransportMode {
    @SerialName("driving") DRIVING,
    @SerialName("motorcycle") MOTORCYCLE,
    @SerialName("tricycle") TRICYCLE,
    @SerialName("truck") TRUCK,
    @SerialName("walking") WALKING,
    @SerialName("cycling") CYCLING,
    ;

    override fun toString(): String = name.lowercase()
}

public enum class AvoidFeature {
    TOLLS,
    FERRIES,
    HIGHWAYS,
    UNPAVED,
    ;

    override fun toString(): String = name.lowercase()
}
