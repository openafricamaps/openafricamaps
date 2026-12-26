package io.github.openafricamaps.android

import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import io.github.openafricamaps.GeoBounds
import io.github.openafricamaps.GeoPoint
import kotlin.math.roundToInt
import kotlin.time.Duration
import kotlin.time.Duration.Companion.milliseconds
import org.maplibre.android.camera.CameraPosition
import org.maplibre.android.camera.CameraUpdate
import org.maplibre.android.camera.CameraUpdateFactory
import org.maplibre.android.geometry.LatLng
import org.maplibre.android.geometry.LatLngBounds
import org.maplibre.android.maps.MapLibreMap

/**
 * Moves the camera of an [OamMap]. Call it from the main thread. Once the map
 * has left the screen it does nothing.
 */
public class OamMapController internal constructor(
    /** The map of MapLibre Native, for what is missing here. */
    public val maplibre: MapLibreMap,
    private val density: Density,
) {
    internal var isActive = true

    /** [bearing] is the heading at the top of the screen, in degrees. */
    public fun moveTo(
        point: GeoPoint,
        zoom: Double = 15.0,
        bearing: Double = 0.0,
        tilt: Double = 0.0,
        duration: Duration = 600.milliseconds,
    ) {
        val camera = CameraPosition.Builder().target(point.toLatLng()).zoom(zoom).bearing(bearing).tilt(tilt).build()
        move(CameraUpdateFactory.newCameraPosition(camera), duration)
    }

    /** Shows all of [points], away from the edges by [padding]. */
    public fun fit(
        points: Collection<GeoPoint>,
        padding: PaddingValues = PaddingValues(48.dp),
        duration: Duration = 600.milliseconds,
    ) {
        if (points.isEmpty()) return
        val bounds = GeoBounds.around(points)
        if (bounds.west == bounds.east && bounds.south == bounds.north) {
            return moveTo(points.first(), duration = duration)
        }
        val update = with(density) {
            CameraUpdateFactory.newLatLngBounds(
                LatLngBounds.from(bounds.north, bounds.east, bounds.south, bounds.west),
                padding.calculateLeftPadding(LayoutDirection.Ltr).toPx().roundToInt(),
                padding.calculateTopPadding().toPx().roundToInt(),
                padding.calculateRightPadding(LayoutDirection.Ltr).toPx().roundToInt(),
                padding.calculateBottomPadding().toPx().roundToInt(),
            )
        }
        move(update, duration)
    }

    public fun zoomBy(levels: Double): Unit = move(CameraUpdateFactory.zoomBy(levels), 250.milliseconds)

    /** What the screen shows; null once the map has left it. */
    public fun visibleBounds(): GeoBounds? {
        if (!isActive) return null
        val region = maplibre.projection.visibleRegion.latLngBounds
        return GeoBounds(region.longitudeWest, region.latitudeSouth, region.longitudeEast, region.latitudeNorth)
    }

    private fun move(update: CameraUpdate, duration: Duration) {
        if (!isActive) return
        val millis = duration.inWholeMilliseconds.toInt()
        if (millis > 0) maplibre.animateCamera(update, millis) else maplibre.moveCamera(update)
    }
}

internal fun GeoPoint.toLatLng() = LatLng(latitude, longitude)

internal fun LatLng.toGeoPoint() = GeoPoint(latitude, longitude)
