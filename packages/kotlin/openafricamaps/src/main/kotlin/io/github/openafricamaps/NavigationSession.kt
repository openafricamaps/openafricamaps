package io.github.openafricamaps

import kotlin.math.abs
import kotlin.math.exp
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.time.Clock
import kotlin.time.Instant
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

// Same engine as `NavigationSession` in the TypeScript SDK: a change here goes
// there too. `NavigationParityTest` replays the same drives in both.

/** Slack around a fix-to-fix move before it is called a jump. */
private const val JUMP_MARGIN_METERS = 50

/** Consistent "impossible" fixes after which the new place is believed. */
private const val JUMP_CONFIRMATIONS = 3

/** Consistent matches needed to pick up the route again after losing it. */
private const val REJOIN_CONFIRMATIONS = 3
private const val SEARCH_MARGIN_METERS = 60.0
private const val BACKTRACK_METERS = 50

/** Weight of an along-route mismatch against a lateral one. */
private const val ALONG_WEIGHT = 0.25
private const val MAX_HEADING_PENALTY_METERS = 40
private const val HEADING_TOLERANCE_DEGREES = 60

/** Below this speed the GPS heading is noise. */
private const val MIN_HEADING_SPEED_MPS = 1.5
private const val MIN_COURSE_METERS = 10

/** A manoeuvre passed between two fixes is still announced within this distance. */
private const val LATE_ANNOUNCEMENT_METERS = 30

/** Going back this far before a manoeuvre makes it the next one again. */
private const val MANEUVER_RETREAT_METERS = 40
private const val STATIONARY_SPEED_MPS = 0.5

/** Inertia of the pace: the first minutes must not swing the arrival time. */
private const val PACE_PRIOR_SECONDS = 120
private const val PACE_MEMORY_SECONDS = 600

/** Events kept for a listener that comes after them. */
private const val BACKLOG = 64

/**
 * Follows a vehicle along its route, announces the turns and asks for a new
 * route when the vehicle leaves it.
 *
 * ```kotlin
 * val session = NavigationSession(oam, destination = GeoPoint(12.65, -7.98), scope = viewModelScope)
 * viewModelScope.launch {
 *     session.events.collect { if (it is NavigationEvent.Announcement) it.text?.let(::speak) }
 * }
 * session.start(GeoPoint(12.6392, -8.0028))
 * session.updatePosition(position, heading = heading, speed = speed)
 * ```
 *
 * It has no timer: everything happens inside [updatePosition] or when a route
 * request settles. Its methods may be called from any thread.
 *
 * This constructor is for routes that do not come straight from an [OamClient].
 *
 * @param waypoints stops before the destination, in order; each one is a route of its own.
 * @param scope where the automatic reroutes run. They end with it.
 */
public class NavigationSession(
    private val loader: RouteLoader,
    destination: GeoPoint,
    private val scope: CoroutineScope,
    waypoints: List<GeoPoint> = emptyList(),
    public val options: NavigationOptions = NavigationOptions(),
    private val clock: Clock = Clock.System,
) {
    public constructor(
        client: OamClient,
        destination: GeoPoint,
        scope: CoroutineScope,
        waypoints: List<GeoPoint> = emptyList(),
        options: NavigationOptions = NavigationOptions(),
        clock: Clock = Clock.System,
    ) : this(
        { from, to ->
            client.navigation(from, to, mode = options.mode, lang = options.lang, avoid = options.avoid)
                .data.routes.firstOrNull()
        },
        destination,
        scope,
        waypoints,
        options,
        clock,
    )

    private val stops = (waypoints + destination).onEach(::requireValid)

    /** Guards everything below. */
    private val lock = Any()

    private var status = NavigationStatus.IDLE

    /** Changes on start and stop: anything started under another epoch is void. */
    @Volatile
    private var epoch = 0
    private var outbox = mutableListOf<() -> NavigationEvent>()
    private val listeners = mutableListOf<Channel<Dated>>()
    private val backlog = ArrayDeque<Dated>()

    private var legs = mutableListOf<RouteLine>()
    private var legIndex = 0
    private var stepIndex = 0
    private var along = 0.0
    private var maxAlong = 0.0
    private var lateral: Double? = null

    private var lastFix: Fix? = null
    private var suspectFix: Fix? = null
    private var suspectCount = 0

    /** Distance and start time of the movement since the last fix matched to the route. */
    private var travelled = 0.0
    private var matchedAt = 0L
    private var missCount = 0
    private var candidate: Candidate? = null

    /** False until the vehicle first reaches the route (it may start in a courtyard). */
    private var joined = true
    private var joinOffset = 0.0

    private var offRoute = false
    private var offSince: Long? = null
    private var offCount = 0

    private var lastRequestId = 0

    /** Answers to requests up to this one are ignored. */
    private var settledRequestId = 0

    /** When each request still unanswered was sent. */
    private val pending = mutableMapOf<Int, Long>()

    /** Automatic requests to send once [lock] is released. */
    private val toSend = mutableListOf<Request>()
    private var lastAttemptAt: Long? = null

    private var movingSeconds = 0.0
    private var plannedSeconds = 0.0

    /**
     * What happens during the trip. Nothing comes after [stop].
     *
     * Without a listener the last events wait for the first one, so it does not
     * matter whether it collects before or after [start].
     */
    public val events: Flow<NavigationEvent> = flow {
        val channel = Channel<Dated>(Channel.UNLIMITED)
        synchronized(lock) {
            backlog.forEach(channel::trySend)
            backlog.clear()
            listeners += channel
        }
        try {
            for (entry in channel) if (entry.epoch == epoch) emit(entry.event)
        } finally {
            synchronized(lock) { listeners -= channel }
        }
    }

    public val state: NavigationState get() = synchronized(lock) { snapshot() }

    /** Route being followed, up to the next stop. */
    public val route: Route? get() = synchronized(lock) { legs.getOrNull(legIndex)?.route }

    /** Routes still to drive, the current one first. */
    public val routes: List<Route> get() = synchronized(lock) { legs.drop(legIndex).map { it.route } }

    /**
     * Fetches the routes and starts guidance.
     *
     * Pass [routes] (one per leg, from `client.navigation()`) to reuse routes the
     * user has already seen. Throws when the request fails; the session is then
     * idle again and [start] can be retried.
     */
    public suspend fun start(origin: GeoPoint, routes: List<Route>? = null): NavigationState {
        val originFix: Fix
        val trip: Int
        synchronized(lock) {
            if (status == NavigationStatus.STARTING || status == NavigationStatus.NAVIGATING) {
                throw NavigationException(
                    NavigationErrorCode.ALREADY_STARTED,
                    "This navigation session is already running.",
                )
            }
            requireValid(origin)
            if (routes != null && routes.size != stops.size) {
                throw NavigationException(
                    NavigationErrorCode.INVALID_ROUTE,
                    "Expected ${stops.size} route(s), one per leg, got ${routes.size}.",
                )
            }
            reset()
            trip = ++epoch
            status = NavigationStatus.STARTING
            originFix = Fix(origin, null, null, now())
            lastFix = originFix
        }

        val measured = try {
            routes?.map(::measure) ?: coroutineScope {
                stops.mapIndexed { i, stop -> async { fetchLeg(if (i == 0) origin else stops[i - 1], stop) } }.awaitAll()
            }
        } catch (error: Throwable) {
            val active = currentCoroutineContext().isActive
            synchronized(lock) {
                if (trip == epoch) status = NavigationStatus.IDLE else if (active) return snapshot()
            }
            throw error
        }
        return update {
            if (trip == epoch) {
                legs = measured.toMutableList()
                status = NavigationStatus.NAVIGATING
                enterLeg(originFix)
                advance(lastFix!!)
                flush()
            }
            snapshot()
        }
    }

    /** Ends guidance. Pending route answers are ignored. */
    public fun stop() {
        synchronized(lock) {
            epoch++
            outbox = mutableListOf()
            backlog.clear()
            cancelRequests()
            if (status != NavigationStatus.ARRIVED) status = NavigationStatus.STOPPED
        }
    }

    /**
     * Feeds one GPS fix. [heading] is in degrees clockwise from north and [speed]
     * in m/s, as Android gives them; both may be missing or negative.
     *
     * Never throws on bad input: an unusable fix is reported by a
     * [NavigationEvent.Problem] and ignored. Does nothing unless a trip is
     * running.
     */
    public fun updatePosition(
        position: GeoPoint,
        heading: Double? = null,
        speed: Double? = null,
    ): NavigationState = update {
        if (status == NavigationStatus.STARTING || status == NavigationStatus.NAVIGATING) {
            accept(position, heading, speed)
            flush()
        }
        snapshot()
    }

    /**
     * Requests a new route now, ignoring the cooldown. Returns once the answer
     * has been applied, ignored or reported; never fails because of the network.
     */
    public suspend fun reroute() {
        val request = synchronized(lock) {
            if (status != NavigationStatus.NAVIGATING) return
            openRequest().also { flush() }
        }
        settle(request)
    }

    /** Gives up the next waypoint and heads for the following stop. */
    public fun skipWaypoint(): NavigationState = update {
        val fix = lastFix
        if (status == NavigationStatus.NAVIGATING && fix != null && legIndex < legs.lastIndex) {
            cancelRequests()
            legIndex++
            enterLeg(fix)
            // The next leg starts at the skipped stop: being away from it must
            // trigger a reroute, unlike a trip starting beside the road.
            joined = true
            missCount = REJOIN_CONFIRMATIONS
            lastAttemptAt = null
            outbox += { NavigationEvent.Progress(snapshot()) }
            flush()
        }
        snapshot()
    }

    /** Changes the session, then sends the requests it asked for. */
    private inline fun <T> update(change: () -> T): T {
        val requests: List<Request>
        val result = synchronized(lock) {
            change().also {
                requests = toSend.toList()
                toSend.clear()
            }
        }
        for (request in requests) scope.launch { settle(request) }
        return result
    }

    // ── Position tracking ───────────────────────────────────────────────────

    private fun accept(position: GeoPoint, heading: Double?, speed: Double?) {
        if (!position.isValid) {
            report(NavigationErrorCode.INVALID_POSITION, "Ignored an invalid position ($position).")
            return
        }
        val fix = Fix(position, usable(heading)?.rem(360), usable(speed), now())
        if (status == NavigationStatus.STARTING) {
            // The route is still loading: remember where the vehicle is by then.
            lastFix = fix
            return
        }
        val verdict = screen(fix)
        if (verdict == Verdict.JUMP) {
            report(NavigationErrorCode.GPS_JUMP, "Ignored an impossible GPS jump.")
            return
        }
        val previous = lastFix
        lastFix = fix
        if (previous != null) travelled += distanceMeters(previous.point, fix.point)
        // After a real relocation nothing links the vehicle to its old progress.
        if (verdict == Verdict.RELOCATED) missCount = REJOIN_CONFIRMATIONS
        advance(fix, previous)
    }

    /** Rejects teleports, unless several fixes in a row agree on the new place. */
    private fun screen(fix: Fix): Verdict {
        val last = lastFix
        if (last == null || isReachable(last, fix)) {
            suspectFix = null
            suspectCount = 0
            return Verdict.OK
        }
        val suspect = suspectFix
        suspectCount = if (suspect != null && isReachable(suspect, fix)) suspectCount + 1 else 1
        suspectFix = fix
        if (suspectCount < JUMP_CONFIRMATIONS) return Verdict.JUMP
        suspectFix = null
        suspectCount = 0
        return Verdict.RELOCATED
    }

    private fun isReachable(from: Fix, to: Fix): Boolean =
        distanceMeters(from.point, to.point) <= JUMP_MARGIN_METERS + options.maxSpeedMps * secondsBetween(from.at, to.at)

    /** One accepted fix: match, off-route check, stops, announcements, reroute. */
    private fun advance(fix: Fix, previous: Fix? = null) {
        val course = courseOf(fix, previous)
        val before = along
        val leg = legIndex
        val wasFollowing = missCount == 0
        val matched = matchPosition(fix, course, previous)

        if (matched && wasFollowing && leg == legIndex && previous != null) learnPace(fix, previous, before)
        trackOffRoute(fix, matched)
        checkStops(fix, matched)

        if (status == NavigationStatus.NAVIGATING) {
            if (matched && !offRoute) announce()
            if (offRoute && options.autoReroute && canReroute(fix.at)) toSend += openRequest()
        }
        outbox += { NavigationEvent.Progress(snapshot()) }
    }

    /**
     * Projects the fix on the route.
     *
     * The search is limited to what the vehicle can have driven since its last
     * matched position. That is what keeps the projection from jumping to a later
     * pass when the route crosses itself or comes back along the same street.
     */
    private fun matchPosition(fix: Fix, course: Double?, previous: Fix?): Boolean {
        val leg = legs[legIndex]
        val reach =
            min(travelled * 3, options.maxSpeedMps * secondsBetween(matchedAt, fix.at)) + SEARCH_MARGIN_METERS
        val expected = along + travelled
        val local = match(leg, fix, course, along - BACKTRACK_METERS - travelled * 1.5, along + reach, expected)
        lateral = local.lateral

        if (missCount < 2) {
            if (local.lateral <= options.offRouteThresholdMeters) {
                follow(local, fix)
                return true
            }
            if (matchNextLeg(leg, fix, course, reach, expected)) return true
        }

        // Lost for several fixes: any part of the route may be next, but a single
        // fix is not proof, the vehicle may only be crossing it.
        val anywhere = match(leg, fix, course, 0.0, leg.total, expected)
        val plausible = anywhere.lateral <= options.offRouteThresholdMeters &&
            leg.headingGap(anywhere.along, course) <= HEADING_TOLERANCE_DEGREES
        if (plausible) {
            val step = if (previous == null) 0.0 else distanceMeters(previous.point, fix.point)
            val last = candidate
            val consistent = last != null && abs(anywhere.along - last.along) <= step * 1.5 + 30
            val count = if (consistent) last.count + 1 else 1
            candidate = Candidate(anywhere.along, count)
            if (count >= REJOIN_CONFIRMATIONS) {
                follow(anywhere, fix)
                maxAlong = anywhere.along
                return true
            }
        } else {
            candidate = null
        }
        missCount++
        return false
    }

    /** A stop passed between two distant fixes: the vehicle is already on the next leg. */
    private fun matchNextLeg(leg: RouteLine, fix: Fix, course: Double?, reach: Double, expected: Double): Boolean {
        val next = legs.getOrNull(legIndex + 1)
        val rest = leg.total - along
        if (next == null || rest > reach) return false
        val match = match(next, fix, course, 0.0, reach - rest, expected - leg.total)
        if (match.lateral > options.offRouteThresholdMeters) return false
        completeStop(fix)
        follow(match, fix)
        return true
    }

    private fun match(leg: RouteLine, fix: Fix, course: Double?, from: Double, to: Double, expected: Double): Match {
        var best: Match? = null
        var bestScore = Double.POSITIVE_INFINITY
        var nearest: Match? = null
        for (i in 0 until leg.points.size - 1) {
            if (leg.cumulative[i + 1] < from || leg.cumulative[i] > to) continue
            val match = leg.project(i, fix.point, from, to)
            if (nearest == null || match.lateral < nearest.lateral) nearest = match
            if (match.lateral > options.offRouteThresholdMeters) continue
            val gap = if (course == null) 0.0 else angleBetween(course, bearingDegrees(leg.points[i], leg.points[i + 1]))
            val excess = max(0.0, gap - HEADING_TOLERANCE_DEGREES)
            val score = match.lateral +
                ALONG_WEIGHT * abs(match.along - expected) +
                MAX_HEADING_PENALTY_METERS * excess / (180 - HEADING_TOLERANCE_DEGREES)
            if (score < bestScore) {
                bestScore = score
                best = match
            }
        }
        return best ?: nearest ?: Match(along, distanceMeters(leg.points.first(), fix.point))
    }

    private fun follow(match: Match, fix: Fix) {
        along = match.along
        maxAlong = max(maxAlong, match.along)
        lateral = match.lateral
        travelled = 0.0
        matchedAt = fix.at
        missCount = 0
        candidate = null
        joined = true
    }

    /** Off route = too far from the line, or clearly driving back along it, for long enough. */
    private fun trackOffRoute(fix: Fix, matched: Boolean) {
        val isOff: Boolean
        if (matched) {
            isOff = maxAlong - along > 2 * options.offRouteThresholdMeters
        } else {
            val distance = lateral ?: 0.0
            if (!joined) joinOffset = min(joinOffset, distance)
            isOff = distance > options.offRouteThresholdMeters + (if (joined) 0.0 else joinOffset)
            // Close to the line but not confirmed yet: no verdict either way.
            if (!isOff && offRoute) return
        }

        if (!isOff) {
            // Back on the planned route: a reroute still in flight is now useless.
            if (offRoute) cancelRequests()
            offRoute = false
            offSince = null
            offCount = 0
            return
        }
        val since = offSince ?: fix.at.also { offSince = it }
        offCount++
        if (!offRoute && offCount >= 2 && fix.at - since >= options.offRouteWindow.inWholeMilliseconds) {
            offRoute = true
            outbox += { NavigationEvent.OffRoute(snapshot()) }
        }
    }

    private fun learnPace(fix: Fix, previous: Fix, before: Double) {
        val seconds = secondsBetween(previous.at, fix.at)
        if (seconds == 0.0) return
        val speed = fix.speed ?: (distanceMeters(previous.point, fix.point) / seconds)
        // A delivery stop says nothing about how fast the vehicle drives.
        if (speed < STATIONARY_SPEED_MPS) return
        val leg = legs[legIndex]
        val decay = exp(-seconds / PACE_MEMORY_SECONDS)
        movingSeconds = movingSeconds * decay + seconds
        plannedSeconds = max(0.0, plannedSeconds * decay + leg.secondsAt(along) - leg.secondsAt(before))
    }

    /** Actual over planned driving time: above 1 when slower than the API expected. */
    private fun pace(): Double =
        ((movingSeconds + PACE_PRIOR_SECONDS) / (plannedSeconds + PACE_PRIOR_SECONDS)).coerceIn(0.5, 2.0)

    // ── Stops ───────────────────────────────────────────────────────────────

    private fun checkStops(fix: Fix, matched: Boolean) {
        val radius = options.arrivalRadiusMeters
        var onRoute = matched
        while (status == NavigationStatus.NAVIGATING) {
            val remaining = legs[legIndex].total - along
            val direct = distanceMeters(fix.point, stops[legIndex])
            // Passing close to the stop on another carriageway, with a long way
            // left on the route, is not an arrival.
            val reached = (onRoute && remaining <= radius) ||
                (direct <= radius && (!onRoute || remaining <= 4 * radius))
            if (!reached) return
            completeStop(fix)
            if (status != NavigationStatus.NAVIGATING) return
            val first = match(legs[legIndex], fix, null, 0.0, SEARCH_MARGIN_METERS, 0.0)
            onRoute = first.lateral <= options.offRouteThresholdMeters
            if (onRoute) follow(first, fix)
        }
    }

    /** Marks the current stop as reached, then moves to the next leg or ends the trip. */
    private fun completeStop(fix: Fix) {
        val leg = legs[legIndex]
        val arrive = leg.steps.lastOrNull()
        if (arrive?.maneuver?.type == ManeuverType.ARRIVE && AnnouncementStage.NOW !in arrive.fired) {
            queueAnnouncement(arrive, AnnouncementStage.NOW, 0.0)
        }
        cancelRequests()
        offRoute = false

        if (legIndex == legs.lastIndex) {
            along = leg.total
            stepIndex = leg.steps.size
            status = NavigationStatus.ARRIVED
            outbox += { NavigationEvent.Arrival(snapshot()) }
            return
        }
        val index = legIndex
        outbox += { NavigationEvent.Waypoint(index, stops[index]) }
        legIndex++
        enterLeg(fix)
    }

    /** Resets the progress on the current leg, for a vehicle located at [fix]. */
    private fun enterLeg(fix: Fix) {
        val start = match(legs[legIndex], fix, null, 0.0, SEARCH_MARGIN_METERS, 0.0)
        along = 0.0
        maxAlong = 0.0
        stepIndex = 0
        lateral = start.lateral
        joined = start.lateral <= options.offRouteThresholdMeters
        joinOffset = start.lateral
        travelled = lastFix?.let { distanceMeters(fix.point, it.point) } ?: 0.0
        matchedAt = fix.at
        missCount = 0
        candidate = null
        offRoute = false
        offSince = null
        offCount = 0
    }

    // ── Manoeuvres and announcements ────────────────────────────────────────

    private fun announce() {
        val steps = legs[legIndex].steps
        val previousIndex = stepIndex
        var index = stepIndex
        while (index > 0 && steps[index - 1].along - along > MANEUVER_RETREAT_METERS) index--
        var missed: Step? = null
        while (index < steps.size && steps[index].maneuver.type != ManeuverType.ARRIVE && steps[index].along <= along) {
            val step = steps[index]
            val isRecent = along - step.along <= LATE_ANNOUNCEMENT_METERS
            missed = if (isRecent && AnnouncementStage.NOW !in step.fired) step else null
            index++
        }
        stepIndex = index

        val next = steps.getOrNull(index)
        val left = if (next == null) 0.0 else next.along - along
        if (index != previousIndex) {
            outbox += { NavigationEvent.Maneuver(next?.maneuver, if (next == null) null else left.roundToInt()) }
        }

        val stage = if (next == null) null else stageAt(next, left)
        // Two manoeuvres at once: only the one still ahead is worth saying.
        if (missed != null && stage != AnnouncementStage.NOW) queueAnnouncement(missed, AnnouncementStage.NOW, 0.0)
        if (next != null && stage != null && stage !in next.fired) queueAnnouncement(next, stage, left)
    }

    private fun stageAt(step: Step, left: Double): AnnouncementStage? {
        val distances = options.announcementDistances
        return when {
            // The arrival itself is announced when the stop is reached.
            left <= distances.now && step.maneuver.type != ManeuverType.ARRIVE -> AnnouncementStage.NOW
            left <= distances.near -> AnnouncementStage.NEAR
            left <= distances.far -> AnnouncementStage.FAR
            else -> null
        }
    }

    private fun queueAnnouncement(step: Step, stage: AnnouncementStage, left: Double) {
        // Reaching a stage makes the earlier ones obsolete.
        step.fired += AnnouncementStage.entries.take(stage.ordinal + 1)
        val maneuver = step.maneuver
        val premature = maneuver.type == ManeuverType.ARRIVE && stage != AnnouncementStage.NOW
        outbox += {
            NavigationEvent.Announcement(
                stage,
                maneuver,
                max(0, left.roundToInt()),
                if (premature) null else maneuver.voiceInstruction,
            )
        }
    }

    // ── Rerouting ───────────────────────────────────────────────────────────

    private fun canReroute(at: Long): Boolean {
        val last = lastAttemptAt
        if (last != null && at - last < options.rerouteCooldown.inWholeMilliseconds) return false
        // One request at a time, but a lost one must not block the trip.
        return pending.values.all { at - it >= options.rerouteTimeout.inWholeMilliseconds }
    }

    /** Notes a request; [settle] sends it. */
    private fun openRequest(): Request {
        val id = ++lastRequestId
        pending[id] = now()
        lastAttemptAt = now()
        outbox += { NavigationEvent.Rerouting(snapshot()) }
        return Request(id, epoch, lastFix!!, stops[legIndex])
    }

    private suspend fun settle(request: Request) {
        var leg: RouteLine? = null
        var failure: Exception? = null
        try {
            leg = fetchLeg(request.from.point, request.to)
        } catch (error: Exception) {
            if (!currentCoroutineContext().isActive) {
                // Cancelled by the caller: nobody waits for this answer any more.
                synchronized(lock) { pending -= request.id }
                throw error
            }
            failure = error
        }

        update {
            // Stopped, back on route, stop reached, or a newer answer already applied.
            if (request.epoch != epoch || request.id <= settledRequestId) return@update
            pending -= request.id
            lastAttemptAt = now()
            if (leg == null) {
                report(
                    NavigationErrorCode.REROUTE_FAILED,
                    "Rerouting failed; the previous route is kept.",
                    failure,
                )
            } else {
                applyReroute(leg, request)
            }
            flush()
        }
    }

    private fun applyReroute(leg: RouteLine, request: Request) {
        settledRequestId = request.id
        pending.keys.removeAll { it < request.id }
        // "Head out on…" makes no sense while already driving.
        leg.steps.firstOrNull()?.let { if (it.maneuver.type == ManeuverType.DEPART) it.fired += AnnouncementStage.entries }
        legs[legIndex] = leg
        enterLeg(request.from)
        outbox += { NavigationEvent.Rerouted(leg.route, snapshot()) }
        // The vehicle kept moving while the request was in flight.
        advance(lastFix!!, request.from)
        // Following the new route: a newer answer would only replace it for nothing.
        if (missCount == 0) cancelRequests()
    }

    private fun cancelRequests() {
        settledRequestId = lastRequestId
        pending.clear()
    }

    private suspend fun fetchLeg(from: GeoPoint, to: GeoPoint): RouteLine = measure(
        loader.load(from, to)
            ?: throw NavigationException(NavigationErrorCode.INVALID_ROUTE, "The API returned no route."),
    )

    // ── State and events ────────────────────────────────────────────────────

    private fun now(): Long = clock.now().toEpochMilliseconds()

    private fun reset() {
        cancelRequests()
        backlog.clear()
        legs = mutableListOf()
        legIndex = 0
        stepIndex = 0
        along = 0.0
        maxAlong = 0.0
        lateral = null
        suspectFix = null
        suspectCount = 0
        offRoute = false
        lastAttemptAt = null
        movingSeconds = 0.0
        plannedSeconds = 0.0
    }

    private fun snapshot(): NavigationState {
        val position = lastFix?.point
        val leg = legs.getOrNull(legIndex) ?: return NavigationState(status, position)

        val pace = pace()
        val stopMeters = leg.total - along
        val stopSeconds = (leg.secondsAt(leg.total) - leg.secondsAt(along)) * pace
        var meters = stopMeters
        var seconds = stopSeconds
        for (later in legs.drop(legIndex + 1)) {
            meters += later.total
            seconds += later.secondsAt(later.total) * pace
        }
        val arrived = status == NavigationStatus.ARRIVED
        val step = if (arrived) null else leg.steps.getOrNull(stepIndex)
        return NavigationState(
            status = status,
            position = position,
            snappedPosition = leg.pointAt(along),
            distanceFromRouteMeters = lateral,
            isOffRoute = offRoute,
            isRerouting = pending.isNotEmpty(),
            remainingDistanceMeters = meters,
            remainingDurationSeconds = seconds,
            arrivalTime = Instant.fromEpochMilliseconds(now() + (seconds * 1000).toLong()),
            nextStop = if (arrived) {
                null
            } else {
                NavigationStop(legIndex, legIndex == legs.lastIndex, stops[legIndex], stopMeters, stopSeconds)
            },
            nextManeuver = step?.maneuver,
            distanceToNextManeuverMeters = step?.let { max(0.0, it.along - along) },
        )
    }

    private fun report(code: NavigationErrorCode, message: String, cause: Throwable? = null) {
        val error = NavigationException(code, message, cause)
        outbox += { NavigationEvent.Problem(error) }
    }

    /**
     * Sends the queued events once the session is consistent again, so that a
     * listener can safely call back into it.
     */
    private fun flush() {
        val events = outbox
        outbox = mutableListOf()
        for (build in events) {
            val entry = Dated(epoch, build())
            if (listeners.isEmpty()) {
                if (backlog.size == BACKLOG) backlog.removeFirst()
                backlog += entry
            } else {
                listeners.toList().forEach { it.trySend(entry) }
            }
        }
    }

    private enum class Verdict { OK, JUMP, RELOCATED }

    private class Dated(val epoch: Int, val event: NavigationEvent)

    private class Candidate(val along: Double, val count: Int)

    private class Request(val id: Int, val epoch: Int, val from: Fix, val to: GeoPoint)

    /** [at] is in epoch milliseconds. */
    private class Fix(val point: GeoPoint, val heading: Double?, val speed: Double?, val at: Long)

    private companion object {
        fun secondsBetween(from: Long, to: Long): Double = max(0, to - from) / 1000.0

        /** Direction of travel: the GPS heading when it is reliable, else the last move. */
        fun courseOf(fix: Fix, previous: Fix?): Double? = when {
            fix.heading != null && (fix.speed == null || fix.speed >= MIN_HEADING_SPEED_MPS) -> fix.heading
            previous != null && distanceMeters(previous.point, fix.point) >= MIN_COURSE_METERS ->
                bearingDegrees(previous.point, fix.point)
            else -> null
        }

        /** Some devices send -1 for "unknown". */
        fun usable(value: Double?): Double? = value?.takeIf { it.isFinite() && it >= 0 }

        fun requireValid(point: GeoPoint) {
            if (!point.isValid) {
                throw NavigationException(NavigationErrorCode.INVALID_POSITION, "Invalid coordinate: $point.")
            }
        }

        fun measure(route: Route): RouteLine = RouteLine.measure(route) ?: throw NavigationException(
            NavigationErrorCode.INVALID_ROUTE,
            "The route cannot be followed: pass one route per leg, with a valid line.",
        )
    }
}
