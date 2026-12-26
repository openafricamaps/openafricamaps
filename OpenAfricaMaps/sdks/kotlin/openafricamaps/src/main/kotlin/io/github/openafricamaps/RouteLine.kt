package io.github.openafricamaps

import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min

/** A place on the line: its distance from the start, and the way to it. */
internal class Match(val along: Double, val lateral: Double)

/** A manoeuvre and its distance from the start of the line. */
internal class Step(val maneuver: RouteManeuver, val along: Double) {
    val fired: MutableSet<AnnouncementStage> = mutableSetOf()
}

/** One route between two consecutive stops, measured once. */
internal class RouteLine private constructor(val route: Route) {
    val points: List<GeoPoint> = route.points

    /** Distance from the start of the line to each point. */
    val cumulative: DoubleArray = cumulativeMeters(points)
    val total: Double = cumulative.last()
    val steps: List<Step>

    /** Planned seconds elapsed at given distances, for the arrival time. */
    private val timeline: List<Moment>

    init {
        val maneuvers = route.legs.firstOrNull()?.maneuvers.orEmpty()
        val positions = placeManeuvers(maneuvers)
        timeline = buildTimeline(maneuvers, positions)
        steps = maneuvers.mapIndexedNotNull { i, maneuver -> positions[i]?.let { Step(maneuver, it) } }
    }

    private class Moment(val along: Double, val seconds: Double)

    private class Option(val along: Double, val cost: Double, val from: Option?, val index: Int)

    /**
     * Finds where each manoeuvre sits on the line (null = not on it).
     *
     * Their distances cannot simply be added up: the API trims both ends of the
     * geometry and absorbs micro-manoeuvres. The location alone is not enough
     * either when the route goes twice through the same junction. So every pass
     * near the location is a candidate, and the ordered combination whose gaps
     * best fit the announced distances wins.
     */
    private fun placeManeuvers(maneuvers: List<RouteManeuver>): Array<Double?> {
        var previous = listOf(Option(0.0, 0.0, null, -1))
        var announced = 0.0
        maneuvers.forEachIndexed { index, maneuver ->
            announced += positive(maneuver.distanceMeters)
            val places = when {
                maneuver.type == ManeuverType.DEPART && index == 0 -> listOf(0.0)
                maneuver.type == ManeuverType.ARRIVE -> listOf(total)
                else -> passesNear(maneuver.location)
            }
            val options = places.mapNotNull { along ->
                var best: Option? = null
                for (from in previous) {
                    if (from.along > along + 1) continue
                    val cost = from.cost + abs(along - from.along - announced)
                    if (best == null || cost < best.cost) best = Option(along, cost, from, index)
                }
                best
            }
            // Cut off with the trimmed ends: skip it, its distance goes to the next one.
            if (options.isNotEmpty()) {
                previous = options
                announced = 0.0
            }
        }

        val positions = arrayOfNulls<Double>(maneuvers.size)
        var option: Option? = previous.minBy { it.cost }
        while (option != null && option.index >= 0) {
            positions[option.index] = option.along
            option = option.from
        }
        return positions
    }

    /** Distances along the line at which it passes through [location]. */
    private fun passesNear(location: GeoPoint?): List<Double> {
        if (location == null || !location.isValid) return emptyList()
        // Manoeuvres normally sit on a vertex; the wider search is for approximate ones.
        for (tolerance in intArrayOf(5, 30)) {
            val margin = tolerance / 100_000.0
            val found = mutableListOf<Double>()
            var current: Match? = null
            for (i in 0 until points.size - 1) {
                val a = points[i]
                val b = points[i + 1]
                val nearby = location.latitude >= min(a.latitude, b.latitude) - margin &&
                    location.latitude <= max(a.latitude, b.latitude) + margin
                val match = if (nearby) project(i, location, 0.0, total) else null
                if (match != null && match.lateral <= tolerance) {
                    // A U-turn passes twice on consecutive segments: two distinct passes.
                    if (current != null && match.along - current.along > 2 * tolerance) {
                        found += current.along
                        current = match
                    } else if (current == null || match.lateral < current.lateral) {
                        current = match
                    }
                } else if (current != null) {
                    found += current.along
                    current = null
                }
            }
            if (current != null) found += current.along
            // Clamped to an end = beyond the line, i.e. trimmed off by the API.
            val inside = if (tolerance == 5) found else found.filter { it > 0 && it < total }
            if (inside.isNotEmpty()) return inside
        }
        return emptyList()
    }

    /**
     * Planned time along the line. Step durations give the shape (a paved avenue
     * is faster than a dirt street), the route duration gives the total: the API
     * rounds each step up to 10 s, so their sum overshoots.
     */
    private fun buildTimeline(maneuvers: List<RouteManeuver>, positions: Array<Double?>): List<Moment> {
        val duration = positive(route.durationSeconds)
        val moments = mutableListOf(Moment(0.0, 0.0))
        fun push(along: Double, weight: Double) {
            val last = moments.last()
            val length = along - last.along
            if (length <= 0) return
            val seconds = if (weight > 0) weight else if (total > 0) length / total * duration else 0.0
            moments += Moment(along, last.seconds + seconds)
        }

        var carried = 0.0
        maneuvers.forEachIndexed { i, maneuver ->
            carried += positive(maneuver.durationSeconds)
            positions[i]?.let {
                push(it, carried)
                carried = 0.0
            }
        }
        push(total, 0.0)

        val sum = moments.last().seconds
        val scale = if (sum > 0) duration / sum else 0.0
        return moments.map { Moment(it.along, it.seconds * scale) }
    }

    fun secondsAt(along: Double): Double {
        for (i in 1 until timeline.size) {
            val a = timeline[i - 1]
            val b = timeline[i]
            if (along <= b.along) {
                val ratio = (along - a.along) / (b.along - a.along)
                return a.seconds + max(0.0, ratio) * (b.seconds - a.seconds)
            }
        }
        return timeline.last().seconds
    }

    fun pointAt(along: Double): GeoPoint {
        val i = segmentAt(along)
        val length = cumulative[i + 1] - cumulative[i]
        val t = if (length > 0) ((along - cumulative[i]) / length).coerceIn(0.0, 1.0) else 0.0
        return interpolate(points[i], points[i + 1], t)
    }

    fun headingGap(along: Double, course: Double?): Double {
        if (course == null) return 0.0
        val i = segmentAt(along)
        return angleBetween(course, bearingDegrees(points[i], points[i + 1]))
    }

    private fun segmentAt(along: Double): Int {
        var i = 0
        while (i < points.size - 2 && cumulative[i + 1] < along) i++
        return i
    }

    /** Closest point of segment [i], restricted to the part between [from] and [to]. */
    fun project(i: Int, position: GeoPoint, from: Double, to: Double): Match {
        val a = points[i]
        val b = points[i + 1]
        val start = cumulative[i]
        val length = cumulative[i + 1] - start
        var t = 0.0
        if (length > 0) {
            val segment = offsetMeters(a, b)
            val target = offsetMeters(a, position)
            t = (target.x * segment.x + target.y * segment.y) / (length * length)
            val low = ((from - start) / length).coerceIn(0.0, 1.0)
            val high = ((to - start) / length).coerceIn(0.0, 1.0)
            t = min(high, max(low, t))
        }
        return Match(along = start + t * length, lateral = distanceMeters(interpolate(a, b, t), position))
    }

    companion object {
        /** Null when the route cannot be followed. */
        fun measure(route: Route): RouteLine? =
            if (route.legs.size <= 1 && route.points.size >= 2 && route.points.all { it.isValid }) {
                RouteLine(route)
            } else {
                null
            }
    }
}

private fun positive(value: Double) = if (value > 0) value else 0.0
