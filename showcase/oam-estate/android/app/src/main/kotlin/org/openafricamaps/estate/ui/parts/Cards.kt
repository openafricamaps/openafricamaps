package org.openafricamaps.estate.ui.parts

import androidx.compose.animation.core.Animatable
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.dp
import coil3.compose.AsyncImage
import kotlinx.coroutines.launch
import org.openafricamaps.estate.LocalGraph
import org.openafricamaps.estate.data.Card
import org.openafricamaps.estate.ui.facts
import org.openafricamaps.estate.ui.kind
import org.openafricamaps.estate.ui.priceText
import org.openafricamaps.estate.ui.theme.ControlShape
import org.openafricamaps.estate.ui.theme.Estate
import org.openafricamaps.estate.ui.theme.Sax
import org.openafricamaps.estate.ui.theme.SaxIcon
import org.openafricamaps.estate.ui.theme.SurfaceShape
import org.openafricamaps.estate.ui.theme.Type

/** Une photo du serveur. Tant qu'elle n'est pas là, on voit le type du bien. */
@Composable
fun Shot(path: String?, description: String?, modifier: Modifier = Modifier, icon: Sax = Sax.Gallery, whole: Boolean = false) {
    Box(modifier.background(Estate.colors.sunk), contentAlignment = Alignment.Center) {
        SaxIcon(icon, null, size = 32.dp, tint = Estate.colors.soft)
        if (path != null) {
            val url = LocalGraph.current.api.photo(path)
            AsyncImage(url, description, Modifier.fillMaxSize(), contentScale = if (whole) ContentScale.Fit else ContentScale.Crop)
        }
    }
}

/** Le cœur. Il répond tout de suite, le serveur suit. */
@Composable
fun Heart(card: Card, onProblem: (String) -> Unit, modifier: Modifier = Modifier, plain: Boolean = false) {
    val graph = LocalGraph.current
    val scope = rememberCoroutineScope()
    val touch = LocalHapticFeedback.current
    val kept = card.id in graph.favorites
    val size = remember { Animatable(1f) }
    LaunchedEffect(kept) {
        if (kept) {
            size.animateTo(1.22f)
            size.animateTo(1f)
        }
    }
    val colors = Estate.colors
    IconAct(
        Sax.Heart,
        "Favori : ${card.title}",
        {
            touch.performHapticFeedback(if (kept) HapticFeedbackType.ToggleOff else HapticFeedbackType.ToggleOn)
            scope.launch { graph.favorites.toggle(card)?.let(onProblem) }
        },
        modifier.semantics { stateDescription = if (kept) "Gardé" else "Pas gardé" }.graphicsLayer { scaleX = size.value; scaleY = size.value },
        filled = kept,
        tint = if (kept) colors.banco else colors.ink,
        back = if (plain) androidx.compose.ui.graphics.Color.Transparent else colors.surface,
    )
}

/** Une annonce dans une liste : la photo, la plaque du prix, puis ce qui compte. */
@Composable
fun ListingCard(card: Card, onOpen: () -> Unit, modifier: Modifier = Modifier, onProblem: (String) -> Unit = {}, heart: Boolean = true, footer: (@Composable () -> Unit)? = null) {
    val colors = Estate.colors
    Column(modifier.fillMaxWidth().clip(SurfaceShape).background(colors.surface).border(1.dp, colors.line, SurfaceShape)) {
        Column(Modifier.clickable(onClickLabel = "Voir le bien", onClick = onOpen)) {
            Box {
                Shot(card.photo, null, Modifier.fillMaxWidth().aspectRatio(16 / 10f), kind(card.kind).icon)
                if (heart) Heart(card, onProblem, Modifier.align(Alignment.TopEnd).padding(10.dp))
                if (card.demo) Tag("Démo", Modifier.align(Alignment.TopStart).padding(12.dp))
            }
            Column(Modifier.padding(start = 14.dp, end = 14.dp, top = 12.dp, bottom = 14.dp), Arrangement.spacedBy(8.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Plate(card.priceText)
                    if (card.fell) Tag("Prix baissé", tone = Tone.BANCO)
                }
                Column {
                    Label(card.title, style = Type.head, lines = 2)
                    Soft(card.facts, style = Type.small, lines = 2)
                }
            }
        }
        footer?.invoke()
    }
}

val Card.fell get() = previousPrice != null && price != null && previousPrice > price

/** La même annonce en une ligne : sur la carte, dans un échange. */
@Composable
fun ListingLine(card: Card, modifier: Modifier = Modifier, onOpen: (() -> Unit)? = null, end: @Composable () -> Unit = {}) {
    Row(
        modifier.fillMaxWidth().then(if (onOpen == null) Modifier else Modifier.clickable(onClickLabel = "Voir le bien", onClick = onOpen)).padding(10.dp),
        Arrangement.spacedBy(12.dp), Alignment.CenterVertically,
    ) {
        Shot(card.photo, null, Modifier.size(84.dp).clip(ControlShape), kind(card.kind).icon)
        Column(Modifier.weight(1f), Arrangement.spacedBy(4.dp)) {
            Plate(card.priceText)
            Label(card.title.ifBlank { "${kind(card.kind).name}, sans titre" }, style = Type.strong, lines = 1)
            Soft(card.facts, style = Type.small, lines = 1)
        }
        end()
    }
}

@Composable
fun CardBone(modifier: Modifier = Modifier) {
    Column(modifier.fillMaxWidth().semantics { contentDescription = "Chargement" }, Arrangement.spacedBy(10.dp)) {
        Bone(Modifier.fillMaxWidth().aspectRatio(16 / 10f), SurfaceShape)
        Bone(Modifier.fillMaxWidth(0.4f).height(28.dp))
        Bone(Modifier.fillMaxWidth(0.8f).height(20.dp))
    }
}
