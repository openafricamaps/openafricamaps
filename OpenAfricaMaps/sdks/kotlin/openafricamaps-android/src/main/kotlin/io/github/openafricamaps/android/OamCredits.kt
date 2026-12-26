package io.github.openafricamaps.android

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathFillType
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import io.github.openafricamaps.OamClient
import kotlin.time.Duration
import kotlin.time.Duration.Companion.seconds
import kotlinx.coroutines.delay

/** The guideline of OpenStreetMap asks for five seconds, or a gesture. */
private enum class Shown(val text: String, val duration: Duration) {
    ICON("", Duration.INFINITE),
    SHORT("© OpenStreetMap", 5.seconds),
    LICENCE(
        "© OpenStreetMap contributors (ODbL 1.0)\nopenstreetmap.org/copyright\nOCHA COD-AB · OpenAfricaMaps",
        10.seconds,
    ),
}

/**
 * The credits of the map: the OpenAfricaMaps icon and "© OpenStreetMap". The text goes away after
 * five seconds; the icon stays, and a tap opens the licences and every data source.
 *
 * [OamMap] shows it. Use it alone only where your own widgets would cover the one of the map: the
 * licence of the data requires it. See the
 * [guideline](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines) of OpenStreetMap.
 *
 * @param compact set it to true after a gesture on the map: only the icon stays.
 * @param offline for a map without a network: a tap first shows the licence here, since the page
 *   of the server may not open.
 */
@Composable
public fun OamCredits(
    client: OamClient,
    modifier: Modifier = Modifier,
    dark: Boolean = false,
    compact: Boolean = false,
    offline: Boolean = false,
) {
    var asked by remember { mutableStateOf(Shown.SHORT) }
    val shown = if (compact && asked == Shown.SHORT) Shown.ICON else asked
    LaunchedEffect(shown) {
        if (shown == Shown.ICON) return@LaunchedEffect
        delay(shown.duration)
        asked = Shown.ICON
    }

    val links = LocalUriHandler.current
    val ink = if (dark) Color(0xFFEDE6E4) else Color(0xFF241C19)
    val label = if (shown == Shown.LICENCE) shown.text else "© OpenStreetMap · OpenAfricaMaps"
    Row(
        modifier
            .clip(RoundedCornerShape(15.dp))
            .background(if (dark) Color(0xDB16110F) else Color(0xE6FFFCF7))
            .clickable {
                if (offline && shown != Shown.LICENCE) {
                    asked = Shown.LICENCE
                    return@clickable
                }
                try {
                    links.openUri(client.legalUrl())
                } catch (_: IllegalArgumentException) {
                    // No browser on this device.
                }
            }
            .semantics { contentDescription = label }
            .defaultMinSize(minHeight = 30.dp)
            .padding(horizontal = 6.dp, vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        OamIcon(ink, if (dark) Color(0xFFC96A4B) else Color(0xFFC4502A))
        if (shown != Shown.ICON) {
            BasicText(
                shown.text,
                Modifier.padding(start = 5.dp, end = 4.dp),
                style = TextStyle(color = ink, fontSize = 11.sp),
            )
        }
    }
}

/** Rounded corners of the frame of the icon: start, control point and end of each curve. */
private val CORNERS = listOf(
    floatArrayOf(4.601f, 0.894f, 4.8f, 0.8f, 4.95f, 0.962f),
    floatArrayOf(7.084f, 3.275f, 7.2f, 3.4f, 7.151f, 3.564f),
    floatArrayOf(6.171f, 6.86f, 6.1f, 7.1f, 5.851f, 7.072f),
    floatArrayOf(1.829f, 6.625f, 1.6f, 6.6f, 1.566f, 6.372f),
    floatArrayOf(1.033f, 2.82f, 1f, 2.6f, 1.201f, 2.505f),
)

/** The OpenAfricaMaps icon: a frame, and a dot in its hole. */
@Composable
private fun OamIcon(frame: Color, dot: Color) {
    val center = Offset(4.5f, 4.2f)
    val path = remember {
        Path().apply {
            fillType = PathFillType.EvenOdd
            for (corner in CORNERS) {
                if (isEmpty) moveTo(corner[0], corner[1]) else lineTo(corner[0], corner[1])
                quadraticTo(corner[2], corner[3], corner[4], corner[5])
            }
            close()
            addOval(Rect(center, 1.45f))
        }
    }
    Canvas(Modifier.size(18.dp)) {
        withTransform({
            scale(size.width / 7.45f, size.width / 7.45f, Offset.Zero)
            translate(-0.3725f, -0.2442f)
        }) {
            drawPath(path, frame)
            drawCircle(dot, 1.1f, center)
        }
    }
}
