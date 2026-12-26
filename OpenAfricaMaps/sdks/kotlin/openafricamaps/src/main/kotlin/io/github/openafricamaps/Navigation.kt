package io.github.openafricamaps

import kotlin.time.Duration
import kotlin.time.Duration.Companion.seconds
import kotlin.time.Instant

public enum class NavigationStatus { IDLE, STARTING, NAVIGATING, ARRIVED, STOPPED }

public enum class NavigationErrorCode {
    /** `start()` was called while a trip is already running. */
    ALREADY_STARTED,

    /** A coordinate is unusable. */
    INVALID_POSITION,

    /** A fix implied an impossible speed and was ignored. */
    GPS_JUMP,

    /** The API answered without a usable route. */
    INVALID_ROUTE,

    /** The reroute request failed; the previous route is kept. See `cause`. */
    REROUTE_FAILED,
}

public class NavigationException(
    public val code: NavigationErrorCode,
    override val message: String,
    cause: Throwable? = null,
) : Exception(message, cause)

public data class NavigationOptions(
    val mode: TransportMode? = null,
    val lang: String? = null,
    val avoid: List<AvoidFeature> = emptyList(),
    /** Request a new route automatically once off route. */
    val autoReroute: Boolean = true,
    /** Distance to the route beyond which a fix counts as off route. */
    val offRouteThresholdMeters: Double = 45.0,
    /** How long the vehicle must stay off route before it is reported. */
    val offRouteWindow: Duration = 5.seconds,
    /** Minimum delay between two automatic reroutes, also after a failure. */
    val rerouteCooldown: Duration = 10.seconds,
    /** After this delay an unanswered reroute no longer blocks the next one. */
    val rerouteTimeout: Duration = 20.seconds,
    /** Distance at which a stop counts as reached. */
    val arrivalRadiusMeters: Double = 25.0,
    val announcementDistances: AnnouncementDistances = AnnouncementDistances(),
    /** Fixes implying a higher speed are treated as GPS jumps. */
    val maxSpeedMps: Double = 60.0,
)

/** Metres before a manoeuvre at which it is announced. */
public data class AnnouncementDistances(
    val far: Double = 200.0,
    val near: Double = 50.0,
    val now: Double = 15.0,
)

public enum class AnnouncementStage { FAR, NEAR, NOW }

public data class NavigationStop(
    /** Index in the waypoints; their number for the destination. */
    val index: Int,
    val isDestination: Boolean,
    val location: GeoPoint,
    val distanceMeters: Double,
    val durationSeconds: Double,
)

public data class NavigationState(
    val status: NavigationStatus,
    /** Last accepted GPS position. */
    val position: GeoPoint? = null,
    /** Position projected on the route; stays at the last known point when off route. */
    val snappedPosition: GeoPoint? = null,
    val distanceFromRouteMeters: Double? = null,
    val isOffRoute: Boolean = false,
    val isRerouting: Boolean = false,
    /** To the final destination, remaining waypoints included. */
    val remainingDistanceMeters: Double = 0.0,
    val remainingDurationSeconds: Double = 0.0,
    val arrivalTime: Instant? = null,
    val nextStop: NavigationStop? = null,
    val nextManeuver: RouteManeuver? = null,
    val distanceToNextManeuverMeters: Double? = null,
)

public sealed interface NavigationEvent {
    /** After every accepted fix and every route change. */
    public data class Progress(val state: NavigationState) : NavigationEvent

    /** Something to say to the driver. */
    public data class Announcement(
        val stage: AnnouncementStage,
        val maneuver: RouteManeuver,
        /** Real distance left to the manoeuvre. */
        val distanceMeters: Int,
        /**
         * What to say, without any distance. Null when the sentence of the API
         * would be wrong at this distance: before the arrival ("you have
         * arrived"), or when the route has no instruction text.
         */
        val text: String?,
    ) : NavigationEvent

    /** The next manoeuvre changed. */
    public data class Maneuver(val maneuver: RouteManeuver?, val distanceMeters: Int?) : NavigationEvent

    /** Once per departure from the route. */
    public data class OffRoute(val state: NavigationState) : NavigationEvent

    public data class Rerouting(val state: NavigationState) : NavigationEvent

    public data class Rerouted(val route: Route, val state: NavigationState) : NavigationEvent

    public data class Waypoint(val index: Int, val location: GeoPoint) : NavigationEvent

    public data class Arrival(val state: NavigationState) : NavigationEvent

    /** The trip goes on. */
    public data class Problem(val error: NavigationException) : NavigationEvent
}

/** Asks for a route between two consecutive stops; null when there is none. */
public fun interface RouteLoader {
    public suspend fun load(from: GeoPoint, to: GeoPoint): Route?
}
