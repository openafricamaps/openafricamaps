package io.github.openafricamaps.android

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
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
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.intl.Locale
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import io.github.openafricamaps.OamClient

private enum class Words(
    val title: String,
    val places: String,
    val borders: String,
    val all: String,
    val close: String,
) {
    FRENCH("Données et licences", "Rues et lieux", "Limites administratives", "Toutes les licences", "Fermer"),
    ENGLISH("Data and licences", "Streets and places", "Administrative borders", "All licences", "Close"),
}

private class CreditsColors(dark: Boolean) {
    val badge = if (dark) Color(0xDB16110F) else Color(0xE6FFFCF7)
    val surface = if (dark) Color(0xFF241C19) else Color(0xFFFFFCF7)
    val ink = if (dark) Color(0xFFEDE6E4) else Color(0xFF241C19)
    val muted = if (dark) Color(0xFFC8BFB9) else Color(0xFF6B6259)
    val line = if (dark) Color(0xFF40352F) else Color(0xFFE6DED6)
    val dot = if (dark) Color(0xFFC96A4B) else Color(0xFFC4502A)
}

/**
 * The credits of the map: the OpenAfricaMaps icon and an "i". A tap opens a window with the sources
 * of the data: OpenStreetMap first, whose licence asks to be named. The window also works without a
 * network.
 *
 * [OamMap] shows it. Use it alone only where your own widgets would cover the one of the map: the
 * licence of the data requires it.
 *
 * @param lang of the window: French, or else English. The one of the phone by default.
 */
@Composable
public fun OamCredits(
    client: OamClient,
    modifier: Modifier = Modifier,
    dark: Boolean = false,
    lang: String? = null,
) {
    var open by remember { mutableStateOf(false) }
    val language = (lang ?: Locale.current.language).split('-', '_').first()
    val words = if (language.equals("fr", ignoreCase = true)) Words.FRENCH else Words.ENGLISH
    val colors = remember(dark) { CreditsColors(dark) }
    // Read here: a dialog has its own, which ignores the one of the app.
    val links = LocalUriHandler.current
    val onLink = { url: String ->
        try {
            links.openUri(url)
        } catch (_: IllegalArgumentException) {
            // No browser on this device.
        }
    }
    Row(
        modifier
            .clip(RoundedCornerShape(15.dp))
            .background(colors.badge)
            .clickable(role = Role.Button) { open = true }
            .semantics { contentDescription = "© OpenStreetMap · OpenAfricaMaps — ${words.title}" }
            .height(30.dp)
            .padding(horizontal = 7.dp),
        horizontalArrangement = Arrangement.spacedBy(5.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        OamIcon(18.dp, colors.ink, colors.dot)
        InfoIcon(colors.ink)
    }
    if (open) {
        Dialog({ open = false }, DialogProperties(usePlatformDefaultWidth = false)) {
            CreditsWindow(client.legalUrl(), words, colors, onLink, onClose = { open = false })
        }
    }
}

/** Where the data comes from. */
@Composable
private fun CreditsWindow(
    legalUrl: String,
    words: Words,
    colors: CreditsColors,
    onLink: (String) -> Unit,
    onClose: () -> Unit,
) {
    Column(
        Modifier
            .padding(24.dp)
            .widthIn(max = 340.dp)
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .background(colors.surface)
            .semantics { paneTitle = words.title }
            .verticalScroll(rememberScrollState())
            .padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
            OamIcon(28.dp, colors.ink, colors.dot)
            Text("OpenAfricaMaps", color = colors.ink, fontSize = 18.sp, fontWeight = FontWeight.SemiBold)
        }
        HorizontalDivider(color = colors.line)
        Column {
            Text(words.places, color = colors.muted, fontSize = 13.sp)
            Link("© OpenStreetMap contributors · ODbL 1.0", colors.ink) {
                onLink("https://www.openstreetmap.org/copyright")
            }
        }
        HorizontalDivider(color = colors.line)
        Column {
            Text(words.borders, color = colors.muted, fontSize = 13.sp)
            Link("OCHA COD-AB · CC BY-IGO", colors.ink) { onLink("https://data.humdata.org/dashboards/cod") }
        }
        HorizontalDivider(color = colors.line)
        FlowRow(
            Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            itemVerticalAlignment = Alignment.CenterVertically,
        ) {
            Link(words.all, colors.ink) { onLink(legalUrl) }
            Button(
                onClose,
                colors = ButtonDefaults.buttonColors(containerColor = colors.ink, contentColor = colors.surface),
            ) { Text(words.close) }
        }
    }
}

@Composable
private fun Link(text: String, color: Color, onClick: () -> Unit) {
    Text(
        text,
        Modifier.clickable(onClick = onClick).padding(vertical = 8.dp),
        color = color,
        fontSize = 15.sp,
        textDecoration = TextDecoration.Underline,
    )
}

/** An "i" in a circle. */
@Composable
private fun InfoIcon(ink: Color) {
    Canvas(Modifier.size(15.dp)) {
        val unit = size.width / 15
        val middle = size.width / 2
        drawCircle(ink, radius = middle - 0.65f * unit, style = Stroke(1.3f * unit))
        drawCircle(ink, radius = 0.9f * unit, center = Offset(middle, 4.6f * unit))
        drawLine(
            ink,
            Offset(middle, 7.2f * unit),
            Offset(middle, 10.8f * unit),
            strokeWidth = 1.5f * unit,
            cap = StrokeCap.Round,
        )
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
private fun OamIcon(size: Dp, frame: Color, dot: Color) {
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
    Canvas(Modifier.size(size)) {
        withTransform({
            scale(this.size.width / 7.45f, this.size.width / 7.45f, Offset.Zero)
            translate(-0.3725f, -0.2442f)
        }) {
            drawPath(path, frame)
            drawCircle(dot, 1.1f, center)
        }
    }
}
