package io.github.openafricamaps.android

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.displayCutout
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.systemBars
import androidx.compose.foundation.layout.union
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalInspectionMode
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import io.github.openafricamaps.GeoPoint
import io.github.openafricamaps.OamClient

/**
 * The OpenAfricaMaps map.
 *
 * Describe what it shows; recomposing changes it:
 *
 * ```kotlin
 * OamMap(
 *     client = oam,
 *     center = GeoPoint(12.6392, -8.0028),
 *     markers = places.map { OamMarker(it.id, it.location, it.name) },
 *     lines = listOfNotNull(route?.let { OamLine("route", it.points) }),
 *     onMarkerTap = { open(it.id) },
 * )
 * ```
 *
 * The map does not read the GPS: pass the [position] your app gets.
 *
 * @param center with [zoom], applies when the map opens; then use the controller of [onReady].
 * @param lang language of the names on the map, e.g. `fr`.
 * @param style a MapLibre style, as JSON, shown instead of the one of the server: the result of
 *   `OfflineArea.style()` for a map without a network. [theme] still chooses the colours of what
 *   is drawn over it.
 * @param position where the user is, drawn as a dot.
 * @param showCredits the licence of the map data requires its credits to stay visible. Set this to
 *   false only to show [OamCredits] elsewhere, clear of your own widgets.
 * @param onReady called once, when the first style is there.
 * @param onTap not called when [onMarkerTap] was.
 * @param onUserMove the user moved the map by hand: stop following their position.
 */
@Composable
public fun OamMap(
    client: OamClient,
    center: GeoPoint,
    modifier: Modifier = Modifier,
    zoom: Double = 13.0,
    theme: OamMapTheme = OamMapTheme.LIGHT,
    lang: String? = null,
    style: String? = null,
    markers: List<OamMarker> = emptyList(),
    lines: List<OamLine> = emptyList(),
    zones: List<OamZone> = emptyList(),
    position: GeoPoint? = null,
    positionColor: Color = Color(0xFF2563EB),
    showCredits: Boolean = true,
    onReady: (OamMapController) -> Unit = {},
    onTap: (GeoPoint) -> Unit = {},
    onLongPress: (GeoPoint) -> Unit = {},
    onMarkerTap: ((OamMarker) -> Unit)? = null,
    onUserMove: () -> Unit = {},
) {
    Box(modifier) {
        if (LocalInspectionMode.current) {
            // The preview of Android Studio cannot run the map engine.
            Box(Modifier.fillMaxSize().background(if (theme.isDark) Color(0xFF241C19) else Color(0xFFEFE9E1)))
        } else {
            val source = StyleSource(
                url = if (style == null) client.styleUrl(theme.styleId, lang) else null,
                json = style,
                dark = theme.isDark,
            )
            MapEngine(
                center,
                zoom,
                source,
                // Copies: a list changed in place would look the same as before.
                MapContent(markers.toList(), lines.toList(), zones.toList(), position, positionColor),
                MapCallbacks(onReady, onTap, onLongPress, onMarkerTap, onUserMove),
            )
        }
        if (showCredits) {
            OamCredits(
                client,
                Modifier
                    .align(Alignment.BottomStart)
                    .windowInsetsPadding(WindowInsets.systemBars.union(WindowInsets.displayCutout))
                    .padding(8.dp),
                dark = theme.isDark,
            )
        }
    }
}

@Composable
private fun MapEngine(
    center: GeoPoint,
    zoom: Double,
    source: StyleSource,
    content: MapContent,
    callbacks: MapCallbacks,
) {
    val context = LocalContext.current
    val host = remember { MapHost(context, center, zoom) }
    SideEffect {
        host.callbacks = callbacks
        host.show(source, content)
    }

    val lifecycle = LocalLifecycleOwner.current.lifecycle
    DisposableEffect(host, lifecycle) {
        val observer = LifecycleEventObserver { _, event -> host.moveTo(event.targetState) }
        lifecycle.addObserver(observer)
        onDispose { lifecycle.removeObserver(observer) }
    }
    AndroidView(factory = { host.view }, modifier = Modifier.fillMaxSize(), onRelease = { host.destroy() })
}

/** Who made the map; a tap opens the licences. See `showCredits` of [OamMap]. */
@Composable
public fun OamCredits(client: OamClient, modifier: Modifier = Modifier, dark: Boolean = false) {
    val links = LocalUriHandler.current
    BasicText(
        text = "© OpenStreetMap · OpenAfricaMaps",
        modifier = modifier
            .clip(RoundedCornerShape(6.dp))
            .background(if (dark) Color(0xDB16110F) else Color(0xE6FFFCF7))
            .clickable {
                try {
                    links.openUri(client.legalUrl())
                } catch (_: IllegalArgumentException) {
                    // No browser on this device.
                }
            }
            .padding(horizontal = 8.dp, vertical = 4.dp),
        style = TextStyle(color = if (dark) Color(0xFFEDE6E4) else Color(0xFF241C19), fontSize = 11.sp),
    )
}
