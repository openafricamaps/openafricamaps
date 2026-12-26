package io.github.openafricamaps

/**
 * Positions along a line, to try a navigation without moving:
 *
 * ```kotlin
 * val drive = RouteDrive(session.route!!.points)
 * val (point, heading) = drive.at(120.0)
 * session.updatePosition(point, heading = heading, speed = 10.0)
 * ```
 */
public class RouteDrive(public val points: List<GeoPoint>) {
    init {
        require(points.size > 1) { "A line has two points at least." }
    }

    private val cumulative = cumulativeMeters(points)

    public val lengthMeters: Double get() = cumulative.last()

    /** Where a vehicle is after [meters], and the way it faces. */
    public fun at(meters: Double): Position {
        var i = 0
        while (i < points.size - 2 && cumulative[i + 1] < meters) i++
        val length = cumulative[i + 1] - cumulative[i]
        val t = if (length > 0) ((meters - cumulative[i]) / length).coerceIn(0.0, 1.0) else 0.0
        return Position(interpolate(points[i], points[i + 1], t), bearingDegrees(points[i], points[i + 1]))
    }

    /** [heading] is in degrees clockwise from north. */
    public data class Position(val point: GeoPoint, val heading: Double)
}

/** Distance from the start of the line to each point. */
internal fun cumulativeMeters(points: List<GeoPoint>): DoubleArray {
    val result = DoubleArray(points.size)
    for (i in 1 until points.size) result[i] = result[i - 1] + distanceMeters(points[i - 1], points[i])
    return result
}
