package io.github.openafricamaps.android

import android.content.ComponentCallbacks2
import android.content.Context
import android.content.res.Configuration
import android.graphics.RectF
import androidx.compose.ui.unit.Density
import androidx.lifecycle.Lifecycle
import io.github.openafricamaps.GeoPoint
import org.maplibre.android.MapLibre
import org.maplibre.android.camera.CameraPosition
import org.maplibre.android.geometry.LatLng
import org.maplibre.android.maps.MapLibreMap
import org.maplibre.android.maps.MapLibreMapOptions
import org.maplibre.android.maps.MapView
import org.maplibre.android.maps.Style
import org.maplibre.android.style.expressions.Expression.get
import org.maplibre.android.style.expressions.Expression.literal
import org.maplibre.android.style.expressions.Expression.sum
import org.maplibre.android.style.layers.CircleLayer
import org.maplibre.android.style.layers.FillLayer
import org.maplibre.android.style.layers.LineLayer
import org.maplibre.android.style.layers.Property
import org.maplibre.android.style.layers.PropertyFactory.circleColor
import org.maplibre.android.style.layers.PropertyFactory.circleOpacity
import org.maplibre.android.style.layers.PropertyFactory.circleRadius
import org.maplibre.android.style.layers.PropertyFactory.circleStrokeColor
import org.maplibre.android.style.layers.PropertyFactory.circleStrokeWidth
import org.maplibre.android.style.layers.PropertyFactory.fillColor
import org.maplibre.android.style.layers.PropertyFactory.fillOpacity
import org.maplibre.android.style.layers.PropertyFactory.lineCap
import org.maplibre.android.style.layers.PropertyFactory.lineColor
import org.maplibre.android.style.layers.PropertyFactory.lineJoin
import org.maplibre.android.style.layers.PropertyFactory.lineWidth
import org.maplibre.android.style.layers.PropertyFactory.textAnchor
import org.maplibre.android.style.layers.PropertyFactory.textColor
import org.maplibre.android.style.layers.PropertyFactory.textField
import org.maplibre.android.style.layers.PropertyFactory.textFont
import org.maplibre.android.style.layers.PropertyFactory.textHaloColor
import org.maplibre.android.style.layers.PropertyFactory.textHaloWidth
import org.maplibre.android.style.layers.PropertyFactory.textOffset
import org.maplibre.android.style.layers.PropertyFactory.textOptional
import org.maplibre.android.style.layers.PropertyFactory.textSize
import org.maplibre.android.style.layers.SymbolLayer
import org.maplibre.android.style.sources.GeoJsonSource

private const val ZONES = "oam-sdk-zones"
private const val LINES = "oam-sdk-lines"
private const val MARKERS = "oam-sdk-markers"
private const val POSITION = "oam-sdk-position"

/** A finger is wider than a marker. */
private const val TOUCH_DP = 10

/** Where the style comes from: its address, or its text. */
internal data class StyleSource(val url: String? = null, val json: String? = null, val dark: Boolean = false)

internal class MapCallbacks(
    val onReady: (OamMapController) -> Unit = {},
    val onTap: (GeoPoint) -> Unit = {},
    val onLongPress: (GeoPoint) -> Unit = {},
    val onMarkerTap: ((OamMarker) -> Unit)? = null,
    val onUserMove: () -> Unit = {},
    /** The user did any of these on the map. */
    val onTouch: () -> Unit = {},
)

/** One map view: its life, its style and what is drawn on it. Main thread only. */
internal class MapHost(private val context: Context, center: GeoPoint, zoom: Double) : ComponentCallbacks2 {
    val view: MapView
    var callbacks = MapCallbacks()

    private val density = Density(context.resources.displayMetrics.density)
    private var map: MapLibreMap? = null
    private var controller: OamMapController? = null

    private var wantedStyle: StyleSource? = null

    /** Null while a style loads: the drawings of the previous one are gone. */
    private var style: Style? = null

    private var wanted = MapContent()
    private var drawn = MapContent()

    private var stage = Lifecycle.State.CREATED

    init {
        MapLibre.getInstance(context)
        val options = MapLibreMapOptions.createFromAttributes(context)
            .camera(CameraPosition.Builder().target(center.toLatLng()).zoom(zoom).build())
            .compassEnabled(false)
            .logoEnabled(false)
            // Replaced by OamCredits.
            .attributionEnabled(false)
        view = MapView(context, options)
        view.onCreate(null)
        context.registerComponentCallbacks(this)
        view.getMapAsync(::onMap)
    }

    private fun onMap(ready: MapLibreMap) {
        if (stage == Lifecycle.State.DESTROYED) return
        map = ready
        ready.addOnMapClickListener { at ->
            callbacks.onTouch()
            tap(ready, at)
        }
        ready.addOnMapLongClickListener { at ->
            callbacks.onTouch()
            callbacks.onLongPress(at.toGeoPoint())
            true
        }
        ready.addOnCameraMoveStartedListener { reason ->
            if (reason == MapLibreMap.OnCameraMoveStartedListener.REASON_API_GESTURE) {
                callbacks.onTouch()
                callbacks.onUserMove()
            }
        }
        loadStyle()
    }

    private fun tap(map: MapLibreMap, at: LatLng): Boolean {
        val onMarkerTap = callbacks.onMarkerTap
        if (onMarkerTap != null && style != null) {
            val pixel = map.projection.toScreenLocation(at)
            val touch = TOUCH_DP * density.density
            val area = RectF(pixel.x - touch, pixel.y - touch, pixel.x + touch, pixel.y + touch)
            for (feature in map.queryRenderedFeatures(area, MARKERS)) {
                val id = feature.getStringProperty("id")
                val marker = wanted.markers.find { it.id == id } ?: continue
                onMarkerTap(marker)
                return true
            }
        }
        callbacks.onTap(at.toGeoPoint())
        return true
    }

    // ── Style and drawings ──────────────────────────────────────────────────

    fun show(source: StyleSource, content: MapContent) {
        wanted = content
        if (source != wantedStyle) {
            wantedStyle = source
            loadStyle()
        } else {
            draw()
        }
    }

    private fun loadStyle() {
        val map = map ?: return
        val source = wantedStyle ?: return
        style = null
        val builder = Style.Builder()
        if (source.json != null) builder.fromJson(source.json) else builder.fromUri(source.url!!)
        map.setStyle(builder) { loaded ->
            // Another style may have been asked for meanwhile.
            if (stage == Lifecycle.State.DESTROYED || source !== wantedStyle) return@setStyle
            addLayers(loaded, source.dark)
            style = loaded
            if (controller == null) {
                controller = OamMapController(map, density).also(callbacks.onReady)
            }
        }
    }

    private fun draw() {
        val style = style ?: return
        fun set(source: String, data: String) = style.getSourceAs<GeoJsonSource>(source)?.setGeoJson(data)
        if (wanted.zones != drawn.zones) set(ZONES, zonesGeoJson(wanted.zones))
        if (wanted.lines != drawn.lines) set(LINES, linesGeoJson(wanted.lines))
        if (wanted.markers != drawn.markers) set(MARKERS, markersGeoJson(wanted.markers))
        if (wanted.position != drawn.position || wanted.positionColor != drawn.positionColor) {
            set(POSITION, positionGeoJson(wanted.position, wanted.positionColor))
        }
        drawn = wanted
    }

    private fun addLayers(style: Style, dark: Boolean) {
        val outline = if (dark) "#16110F" else "#FFFFFF"
        val text = if (dark) "#EDE6E4" else "#241C19"
        style.addSource(GeoJsonSource(ZONES, zonesGeoJson(wanted.zones)))
        style.addSource(GeoJsonSource(LINES, linesGeoJson(wanted.lines)))
        style.addSource(GeoJsonSource(MARKERS, markersGeoJson(wanted.markers)))
        style.addSource(GeoJsonSource(POSITION, positionGeoJson(wanted.position, wanted.positionColor)))
        drawn = wanted

        style.addLayer(
            FillLayer(ZONES, ZONES).withProperties(fillColor(get("color")), fillOpacity(get("opacity"))),
        )
        style.addLayer(LineLayer("$ZONES-outline", ZONES).withProperties(lineColor(get("color")), lineWidth(2f)))
        val round = arrayOf(lineCap(Property.LINE_CAP_ROUND), lineJoin(Property.LINE_JOIN_ROUND))
        style.addLayer(
            LineLayer("$LINES-outline", LINES)
                .withProperties(lineColor(outline), lineWidth(sum(get("width"), literal(4))), *round),
        )
        style.addLayer(
            LineLayer(LINES, LINES).withProperties(lineColor(get("color")), lineWidth(get("width")), *round),
        )
        style.addLayer(
            CircleLayer(MARKERS, MARKERS).withProperties(
                circleColor(get("color")),
                circleRadius(get("radius")),
                circleStrokeColor(outline),
                circleStrokeWidth(2.5f),
            ),
        )
        style.addLayer(
            SymbolLayer("$MARKERS-label", MARKERS).withProperties(
                textField(get("label")),
                textFont(arrayOf("Noto Sans Medium")),
                textSize(13f),
                textAnchor(Property.TEXT_ANCHOR_TOP),
                textOffset(arrayOf(0f, 0.9f)),
                textOptional(true),
                textColor(text),
                textHaloColor(outline),
                textHaloWidth(1.5f),
            ),
        )
        style.addLayer(
            CircleLayer("$POSITION-halo", POSITION)
                .withProperties(circleColor(get("color")), circleRadius(18f), circleOpacity(0.2f)),
        )
        style.addLayer(
            CircleLayer(POSITION, POSITION).withProperties(
                circleColor(get("color")),
                circleRadius(7f),
                circleStrokeColor("#FFFFFF"),
                circleStrokeWidth(3f),
            ),
        )
    }

    // ── Life ────────────────────────────────────────────────────────────────

    /** Follows the screen, one step at a time as MapLibre expects. */
    fun moveTo(state: Lifecycle.State) {
        if (stage == Lifecycle.State.DESTROYED) return
        val target = state.coerceAtLeast(Lifecycle.State.CREATED)
        if (stage < Lifecycle.State.STARTED && target >= Lifecycle.State.STARTED) view.onStart()
        if (stage < Lifecycle.State.RESUMED && target >= Lifecycle.State.RESUMED) view.onResume()
        if (stage >= Lifecycle.State.RESUMED && target < Lifecycle.State.RESUMED) view.onPause()
        if (stage >= Lifecycle.State.STARTED && target < Lifecycle.State.STARTED) view.onStop()
        stage = target
    }

    fun destroy() {
        if (stage == Lifecycle.State.DESTROYED) return
        moveTo(Lifecycle.State.CREATED)
        stage = Lifecycle.State.DESTROYED
        context.unregisterComponentCallbacks(this)
        controller?.isActive = false
        map = null
        style = null
        view.onDestroy()
    }

    override fun onConfigurationChanged(newConfig: Configuration) = Unit

    override fun onTrimMemory(level: Int) {
        if (level >= ComponentCallbacks2.TRIM_MEMORY_BACKGROUND) view.onLowMemory()
    }

    @Deprecated("Deprecated in Java")
    override fun onLowMemory() = view.onLowMemory()
}
