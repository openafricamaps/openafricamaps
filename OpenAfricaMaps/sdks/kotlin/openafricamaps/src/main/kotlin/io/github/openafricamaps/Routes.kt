package io.github.openafricamaps

import kotlin.time.Duration
import kotlin.time.Instant
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

// ── Requests ────────────────────────────────────────────────────────────────

/** One GPS point of `mapMatching()`. */
public data class TrackPoint(
    val location: GeoPoint,
    val timestamp: Instant? = null,
    val accuracyMeters: Double? = null,
)

/** Where the tour of `optimize()` starts. */
public enum class TourSource {
    ANY,
    FIRST,
    ;

    override fun toString(): String = name.lowercase()
}

/** Where the tour of `optimize()` ends. */
public enum class TourDestination {
    ANY,
    LAST,
    ;

    override fun toString(): String = name.lowercase()
}

/** A driver of `optimizeFleet()`. */
public data class FleetVehicle(
    val id: String,
    val start: GeoPoint,
    /** Back to [start] when null. */
    val end: GeoPoint? = null,
    /** The tour ends at its last stop. */
    val openEnd: Boolean? = null,
    /** In the unit of [FleetStop.demand]: parcels, kilos… */
    val capacity: Double? = null,
    val maxStops: Int? = null,
    /** Leaves at this moment; at `departureTime` when null. */
    val availableFrom: Instant? = null,
    val availableUntil: Instant? = null,
)

/** A stop of `optimizeFleet()`. */
public data class FleetStop(
    val id: String,
    val at: GeoPoint,
    val demand: Double? = null,
    /** Time spent on the spot. */
    val service: Duration? = null,
    /** Not served before; the vehicle waits. */
    val notBefore: Instant? = null,
    val notAfter: Instant? = null,
)

// ── Answers ─────────────────────────────────────────────────────────────────

@Serializable
public enum class ManeuverType {
    @SerialName("depart") DEPART,
    @SerialName("turn") TURN,
    @SerialName("roundabout") ROUNDABOUT,
    @SerialName("fork") FORK,
    @SerialName("merge") MERGE,
    @SerialName("ramp") RAMP,

    /** Also given to a type this version does not know. */
    @SerialName("continue") CONTINUE,
    @SerialName("arrive") ARRIVE,
    ;

    override fun toString(): String = name.lowercase()
}

@Serializable
public enum class ManeuverModifier {
    @SerialName("left") LEFT,
    @SerialName("right") RIGHT,
    @SerialName("slight left") SLIGHT_LEFT,
    @SerialName("slight right") SLIGHT_RIGHT,
    @SerialName("sharp left") SHARP_LEFT,
    @SerialName("sharp right") SHARP_RIGHT,
    @SerialName("straight") STRAIGHT,
    @SerialName("uturn") UTURN,
    ;

    override fun toString(): String = name.lowercase().replace('_', ' ')
}

@Serializable
public data class ManeuverLandmark(
    val id: String,
    val name: String,
    val category: String? = null,
    val distanceMeters: Double,
    /** Turn `after` passing it, just `before` reaching it, or level with it (`at`). */
    val position: String,
)

/** A second turn, too close to the first to be announced on its own. */
@Serializable
public data class SecondaryManeuver(
    val type: ManeuverType = ManeuverType.CONTINUE,
    val modifier: ManeuverModifier? = null,
    val streetName: String? = null,
)

@Serializable
public data class Lane(
    val indications: List<String> = emptyList(),
    /** Whether this lane leads where the route goes. */
    val valid: Boolean,
)

@Serializable
public data class RouteIntersection(
    val location: GeoPoint,
    val bearings: List<Double> = emptyList(),
    val lanes: List<Lane> = emptyList(),
)

@Serializable
public data class RouteManeuver(
    val type: ManeuverType = ManeuverType.CONTINUE,
    val modifier: ManeuverModifier? = null,
    /** Roundabout exit number, from 1. */
    val exit: Int? = null,
    val streetName: String? = null,
    /** From the previous manoeuvre to this one. */
    val distanceMeters: Double = 0.0,
    val durationSeconds: Double = 0.0,
    val location: GeoPoint? = null,
    /** Set by `navigation()` only. */
    val instruction: String? = null,
    val voiceInstruction: String? = null,
    /** Set by `navigation()` on turns without a street name, when one is known. */
    val landmark: ManeuverLandmark? = null,
    /** `critical`, `important`, `normal` or `low`. */
    val importance: String = "normal",
    val secondary: SecondaryManeuver? = null,
    /** Headings in degrees (0 = north), null when unknown. */
    val bearingBefore: Double? = null,
    val bearingAfter: Double? = null,
    /** Junctions met from this manoeuvre to the next one. */
    val intersections: List<RouteIntersection> = emptyList(),
)

@Serializable
public data class RouteLeg(
    val distanceMeters: Double = 0.0,
    val durationSeconds: Double = 0.0,
    val maneuvers: List<RouteManeuver> = emptyList(),
)

/** A computed trip. */
@Serializable
public data class Route(
    val distanceMeters: Double,
    val durationSeconds: Double,
    /** The line to draw. */
    @SerialName("geometry")
    @Serializable(LineSerializer::class)
    val points: List<GeoPoint> = emptyList(),
    val legs: List<RouteLeg> = emptyList(),
)

@Serializable
public data class DirectionsResult(
    /** Best one first. */
    val routes: List<Route> = emptyList(),
    val engine: String = "",
    /** Language of the instructions, set by `navigation()`. */
    val language: String? = null,
)

@Serializable
public data class EtaResult(
    val mode: TransportMode? = null,
    val distanceMeters: Double,
    val durationSeconds: Double,
    val departAt: Instant,
    val arriveAt: Instant,
    val trafficAware: Boolean,
    val engine: String,
)

@Serializable
public data class MatrixResult(
    val mode: TransportMode? = null,
    val origins: List<GeoPoint> = emptyList(),
    /** The origins again when no destination was given. */
    val destinations: List<GeoPoint> = emptyList(),
    /** `durations[i][j]`: seconds from origin i to destination j; null without a road. */
    val durations: List<List<Double?>>,
    /** Same indices, in metres. */
    val distances: List<List<Double?>>,
    val engine: String,
)

@Serializable
public data class MatchedPoint(
    val location: GeoPoint,
    val offsetMeters: Double? = null,
    val streetName: String? = null,
    /** Index of the point sent. */
    val sourceIndex: Int,
)

@Serializable
public data class MatchedSegment(
    @SerialName("geometry")
    @Serializable(LineSerializer::class)
    val points: List<GeoPoint> = emptyList(),
    val distanceMeters: Double,
    val confidence: Double? = null,
)

@Serializable
public data class MapMatchResult(
    val points: List<MatchedPoint> = emptyList(),
    /**
     * One entry per continuous stretch: a GPS gap splits the track. Draw these
     * rather than [line], which goes straight over the gap.
     */
    val segments: List<MatchedSegment> = emptyList(),
    /** Every segment, joined. */
    @SerialName("geometry")
    @Serializable(LineSerializer::class)
    val line: List<GeoPoint> = emptyList(),
    val distanceMeters: Double,
    val confidence: Double? = null,
    val engine: String,
)

@Serializable
public data class OptimizeResult(
    val route: Route,
    /** Indices of the points sent, in the order to visit them. */
    val waypointOrder: List<Int>,
    val waypoints: List<OptimizedWaypoint> = emptyList(),
    val engine: String,
)

@Serializable
public data class OptimizedWaypoint(
    val inputIndex: Int,
    val tripIndex: Int,
    val location: GeoPoint,
    val name: String? = null,
)

@Serializable
public data class FleetTourStop(
    val stop: String,
    val arrival: Instant,
    /** Later than [arrival] when the vehicle waits for `notBefore`. */
    val serviceStart: Instant,
    val departure: Instant,
    val waitingSeconds: Double,
)

@Serializable
public data class FleetTour(
    val vehicle: String,
    val stops: List<FleetTourStop> = emptyList(),
    /** Sum of the `demand` carried. */
    val load: Double,
    val departure: Instant,
    val end: Instant,
    /** From departure to end, waits and time on the spot included. */
    val durationSeconds: Double,
    val travelSeconds: Double,
    val distanceMeters: Double,
    /** The line to draw; empty with `geometry = false`. */
    @SerialName("geometry")
    @Serializable(LineSerializer::class)
    val points: List<GeoPoint> = emptyList(),
)

@Serializable
public data class UnassignedStop(
    val stop: String,
    /**
     * `UNREACHABLE`: no road. `CAPACITY`: heavier than any vehicle can take.
     * `TIME`: nobody can be there in time. `NO_ROOM`: the vehicles are full.
     */
    val reason: String,
)

@Serializable
public data class FleetTotals(
    val distanceMeters: Double,
    val travelSeconds: Double,
    val durationSeconds: Double,
)

@Serializable
public data class FleetResult(
    /** Vehicles with at least one stop. */
    val tours: List<FleetTour> = emptyList(),
    val unassigned: List<UnassignedStop> = emptyList(),
    val unusedVehicles: List<String> = emptyList(),
    val totals: FleetTotals,
    val engine: String,
)

@Serializable
public data class NearestResult(val points: List<NearestPoint> = emptyList(), val engine: String)

@Serializable
public data class NearestPoint(val location: GeoPoint, val distanceMeters: Double, val name: String? = null)

/** What can be reached within [minutes]. */
public data class Isochrone(
    val minutes: Double,
    val mode: TransportMode?,
    val reachable: Boolean,
    /** Null when nothing can be reached. */
    val polygon: GeoPolygon?,
)

@Serializable
internal class IsochroneCollection(val features: List<Feature> = emptyList()) {
    @Serializable
    class Feature(
        val properties: Properties,
        @Serializable(PolygonsSerializer::class)
        val geometry: List<GeoPolygon> = emptyList(),
    ) {
        fun toIsochrone() =
            Isochrone(properties.minutes, properties.mode, properties.reachable, geometry.firstOrNull())
    }

    @Serializable
    class Properties(val minutes: Double, val mode: TransportMode? = null, val reachable: Boolean = true)
}
