package org.openafricamaps.estate.ui.parts

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.error
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.OffsetMapping
import androidx.compose.ui.text.input.TransformedText
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import org.openafricamaps.estate.ui.digits
import org.openafricamaps.estate.ui.theme.ControlShape
import org.openafricamaps.estate.ui.theme.Estate
import org.openafricamaps.estate.ui.theme.PlateShape
import org.openafricamaps.estate.ui.theme.Sax
import org.openafricamaps.estate.ui.theme.SaxIcon
import org.openafricamaps.estate.ui.theme.SurfaceShape
import org.openafricamaps.estate.ui.theme.Type

@Composable
fun Label(text: String, modifier: Modifier = Modifier, style: TextStyle = LocalTextStyle.current, color: Color = Color.Unspecified, lines: Int = Int.MAX_VALUE, align: TextAlign? = null) =
    Text(text, modifier, style = style, color = color, maxLines = lines, overflow = TextOverflow.Ellipsis, textAlign = align)

@Composable
fun Soft(text: String, modifier: Modifier = Modifier, style: TextStyle = Type.body, lines: Int = Int.MAX_VALUE, align: TextAlign? = null) =
    Label(text, modifier, style, Estate.colors.soft, lines, align)

/** La plaque d'une porte : un filet clair à l'intérieur du bord. Elle porte un prix ou un numéro. */
@Composable
fun Plate(text: String, modifier: Modifier = Modifier, big: Boolean = false) {
    val colors = Estate.colors
    Box(
        modifier.clip(PlateShape).background(colors.plate).padding(3.dp).border(1.dp, colors.plateLine, RoundedCornerShape(3.dp)),
        contentAlignment = Alignment.Center,
    ) {
        Label(
            text,
            Modifier.padding(horizontal = if (big) 14.dp else 9.dp, vertical = if (big) 7.dp else 3.dp),
            if (big) Type.title else Type.smallStrong,
            colors.plateInk,
        )
    }
}

enum class Tone { PLAIN, OLIVE, BANCO, STOP }

@Composable
fun Tag(text: String, modifier: Modifier = Modifier, tone: Tone = Tone.PLAIN) {
    val colors = Estate.colors
    val (back, ink) = when (tone) {
        Tone.PLAIN -> colors.sunk to colors.ink
        Tone.OLIVE -> colors.oliveWash to colors.olive
        Tone.BANCO -> colors.bancoWash to colors.banco
        Tone.STOP -> colors.stopWash to colors.stop
    }
    Label(text, modifier.clip(PlateShape).background(back).padding(horizontal = 8.dp, vertical = 3.dp), Type.smallStrong, ink, lines = 1)
}

// ── Agir ────────────────────────────────────────────────────────────────────

enum class Act { MAIN, LINE, STOP, BARE }

@Composable
fun Button(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, act: Act = Act.MAIN, icon: Sax? = null, busy: Boolean = false, enabled: Boolean = true) {
    val colors = Estate.colors
    val (back, ink) = when (act) {
        Act.MAIN -> colors.olive to colors.oliveInk
        Act.STOP -> colors.stop to colors.stopInk
        Act.LINE -> colors.surface to colors.ink
        Act.BARE -> Color.Transparent to colors.olive
    }
    Row(
        modifier.alpha(if (enabled) 1f else 0.45f).clip(ControlShape).background(back)
            .then(if (act == Act.LINE) Modifier.border(1.dp, colors.field, ControlShape) else Modifier)
            .clickable(enabled && !busy, role = Role.Button, onClick = onClick)
            .semantics { if (busy) stateDescription = "En cours" }
            .defaultMinSize(minHeight = 52.dp).padding(horizontal = 16.dp, vertical = 8.dp),
        Arrangement.spacedBy(10.dp, Alignment.CenterHorizontally), Alignment.CenterVertically,
    ) {
        CompositionLocalProvider(LocalContentColor provides ink) {
            if (busy) Dots(ink) else icon?.let { SaxIcon(it, null, size = 22.dp) }
            Label(text, style = Type.strong, align = TextAlign.Center)
        }
    }
}

/** Trois points qui respirent : on sait que ça travaille, sans roue qui tourne. */
@Composable
fun Dots(color: Color) {
    val beat = rememberInfiniteTransition(label = "attente")
    Row(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
        for (dot in 0..2) {
            val strength by beat.animateFloat(0.25f, 1f, infiniteRepeatable(tween(520, dot * 160), RepeatMode.Reverse), label = "point")
            Box(Modifier.size(6.dp).alpha(strength).clip(RoundedCornerShape(3.dp)).background(color))
        }
    }
}

@Composable
fun IconAct(icon: Sax, description: String, onClick: () -> Unit, modifier: Modifier = Modifier, filled: Boolean = false, tint: Color = LocalContentColor.current, back: Color = Color.Transparent, line: Boolean = false) {
    Box(
        modifier.size(48.dp).clip(ControlShape).background(back)
            .then(if (line) Modifier.border(1.dp, Estate.colors.line, ControlShape) else Modifier)
            .clickable(role = Role.Button, onClick = onClick).semantics { contentDescription = description },
        contentAlignment = Alignment.Center,
    ) { SaxIcon(icon, null, filled = filled, tint = tint) }
}

/** Le retour, le même partout. */
@Composable
fun BackButton(onBack: () -> Unit, modifier: Modifier = Modifier, back: Color = Color.Transparent) = IconAct(Sax.ArrowLeft1, "Retour", onBack, modifier, back = back)

/** Une valeur parmi d'autres, ou plusieurs. */
@Composable
fun Choice(text: String, selected: Boolean, onClick: () -> Unit, modifier: Modifier = Modifier, icon: Sax? = null, single: Boolean = false) {
    val colors = Estate.colors
    val back by animateColorAsState(if (selected) colors.olive else colors.surface, tween(140), label = "choix")
    val ink = if (selected) colors.oliveInk else colors.ink
    Row(
        modifier.clip(ControlShape).background(back).border(1.dp, if (selected) colors.olive else colors.line, ControlShape)
            .then(if (single) Modifier.selectable(selected, role = Role.RadioButton, onClick = onClick) else Modifier.toggleable(selected, role = Role.Checkbox) { onClick() })
            .defaultMinSize(minHeight = 48.dp).padding(horizontal = 14.dp, vertical = 6.dp),
        Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally), Alignment.CenterVertically,
    ) {
        icon?.let { SaxIcon(it, null, size = 20.dp, filled = selected, tint = ink) }
        Label(text, style = Type.strong, color = ink)
    }
}

/** Une ligne à cocher, avec son explication. */
@Composable
fun Switch(text: String, checked: Boolean, onChange: (Boolean) -> Unit, modifier: Modifier = Modifier, detail: String? = null) {
    val colors = Estate.colors
    Row(
        modifier.fillMaxWidth().toggleable(checked, role = Role.Switch, onValueChange = onChange).heightIn(min = 56.dp).padding(vertical = 8.dp),
        Arrangement.spacedBy(16.dp), Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            Label(text, style = Type.strong)
            detail?.let { Soft(it, style = Type.small) }
        }
        // Vide, un simple cadre ; coché, l'icône pleine prend sa place.
        Box(Modifier.size(32.dp), contentAlignment = Alignment.Center) {
            if (checked) SaxIcon(Sax.TickSquare, null, size = 32.dp, filled = true, tint = colors.olive) else Box(Modifier.size(27.dp).border(1.5.dp, colors.field, ControlShape))
        }
    }
}

// ── Écrire ──────────────────────────────────────────────────────────────────

/** Groupe les chiffres par trois pendant la frappe, sans changer ce qui est écrit. */
private object Thousands : VisualTransformation {
    override fun filter(text: AnnotatedString): TransformedText {
        val raw = text.text
        val shown = raw.toLongOrNull()?.let(::digits)?.takeIf { it.count(Char::isDigit) == raw.length } ?: raw
        return TransformedText(
            AnnotatedString(shown),
            object : OffsetMapping {
                override fun originalToTransformed(offset: Int): Int {
                    var seen = 0
                    shown.forEachIndexed { index, char -> if (seen == offset) return index else if (char.isDigit()) seen++ }
                    return shown.length
                }

                override fun transformedToOriginal(offset: Int) = shown.take(offset).count(Char::isDigit).coerceAtMost(raw.length)
            },
        )
    }
}

@Composable
fun Field(
    value: String,
    onChange: (String) -> Unit,
    label: String,
    modifier: Modifier = Modifier,
    error: String? = null,
    hint: String? = null,
    unit: String? = null,
    lines: Int = 1,
    keyboard: KeyboardOptions = KeyboardOptions.Default,
    actions: KeyboardActions = KeyboardActions.Default,
    visual: VisualTransformation = VisualTransformation.None,
    enabled: Boolean = true,
) {
    val colors = Estate.colors
    OutlinedTextField(
        value, onChange, modifier.fillMaxWidth().semantics { error?.let { error(it) } }, enabled,
        textStyle = Type.body,
        label = { Label(label) },
        suffix = unit?.let { { Soft(it) } },
        supportingText = (error ?: hint)?.let { { Label(it, style = Type.small, color = if (error != null) colors.stop else colors.soft) } },
        isError = error != null,
        singleLine = lines == 1, minLines = lines, maxLines = if (lines == 1) 1 else lines + 6,
        keyboardOptions = keyboard, keyboardActions = actions, visualTransformation = visual,
        shape = ControlShape,
        colors = OutlinedTextFieldDefaults.colors(focusedContainerColor = colors.surface, unfocusedContainerColor = colors.surface, errorContainerColor = colors.surface),
    )
}

@Composable
fun NumberField(value: Long?, onChange: (Long?) -> Unit, label: String, modifier: Modifier = Modifier, unit: String? = null, error: String? = null, hint: String? = null, most: Int = 11) =
    Field(
        value?.toString().orEmpty(), { typed -> onChange(typed.filter(Char::isDigit).take(most).toLongOrNull()) }, label, modifier, error, hint, unit,
        keyboard = KeyboardOptions(keyboardType = KeyboardType.Number), visual = Thousands,
    )

/** Un petit nombre se compte au doigt. */
@Composable
fun Counter(label: String, value: Int?, onChange: (Int?) -> Unit, modifier: Modifier = Modifier, least: Int = 0, most: Int = 30, empty: String = "Non dit", error: String? = null, text: (Int) -> String = Int::toString) {
    Row(modifier.fillMaxWidth().heightIn(min = 56.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Label(label, style = Type.strong)
            error?.let { Label(it, style = Type.small, color = Estate.colors.stop) }
        }
        IconAct(Sax.Minus, "$label : moins", { onChange(value?.let { if (it > least) it - 1 else null }) }, back = Estate.colors.surface, line = true)
        Label(value?.let(text) ?: empty, Modifier.widthIn(min = 72.dp).semantics { liveRegion = LiveRegionMode.Polite }, Type.strong, align = TextAlign.Center, color = if (value == null) Estate.colors.soft else Color.Unspecified)
        IconAct(Sax.Add, "$label : plus", { onChange(((value ?: (least - 1)) + 1).coerceAtMost(most)) }, back = Estate.colors.surface, line = true)
    }
}

// ── Attendre, manquer, échouer ──────────────────────────────────────────────

/** La place d'un contenu qui arrive. */
@Composable
fun Bone(modifier: Modifier = Modifier, shape: Shape = ControlShape) {
    val strength by rememberInfiniteTransition(label = "chargement").animateFloat(1f, 0.55f, infiniteRepeatable(tween(850), RepeatMode.Reverse), label = "pouls")
    Box(modifier.alpha(strength).clip(shape).background(Estate.colors.sunk))
}

/** Rien à montrer, ou une panne : ce qui se passe, et quoi faire. */
@Composable
fun Notice(icon: Sax, title: String, text: String, modifier: Modifier = Modifier, action: String? = null, onAction: () -> Unit = {}) {
    Column(modifier.fillMaxWidth().padding(horizontal = 32.dp, vertical = 40.dp), Arrangement.spacedBy(6.dp), Alignment.CenterHorizontally) {
        SaxIcon(icon, null, Modifier.padding(bottom = 8.dp), size = 40.dp, tint = Estate.colors.soft)
        Label(title, style = Type.title, align = TextAlign.Center)
        Soft(text, align = TextAlign.Center)
        action?.let { Button(it, onAction, Modifier.padding(top = 14.dp), Act.LINE) }
    }
}

/** Une phrase qui compte, sur un fond teinté. */
@Composable
fun Banner(text: String, tone: Tone, modifier: Modifier = Modifier, icon: Sax = Sax.InfoCircle, action: String? = null, onAction: () -> Unit = {}) {
    val colors = Estate.colors
    val (back, ink) = when (tone) {
        Tone.PLAIN -> colors.sunk to colors.ink
        Tone.OLIVE -> colors.oliveWash to colors.olive
        Tone.BANCO -> colors.bancoWash to colors.banco
        Tone.STOP -> colors.stopWash to colors.stop
    }
    Row(modifier.fillMaxWidth().clip(ControlShape).background(back).semantics { liveRegion = LiveRegionMode.Polite }.padding(start = 12.dp, end = 12.dp, top = 10.dp, bottom = 10.dp), Arrangement.spacedBy(10.dp)) {
        SaxIcon(icon, null, Modifier.padding(top = 1.dp), size = 22.dp, filled = true, tint = ink)
        Column(Modifier.weight(1f)) {
            Label(text, color = colors.ink)
            action?.let { Label(it, Modifier.clip(PlateShape).clickable(role = Role.Button, onClick = onAction).defaultMinSize(minHeight = 48.dp).padding(top = 12.dp), Type.strong, ink) }
        }
    }
}

// ── Mettre en page ──────────────────────────────────────────────────────────

@Composable
fun Bar(title: String, onBack: (() -> Unit)? = null, actions: @Composable RowScope.() -> Unit = {}) {
    Row(
        Modifier.fillMaxWidth().background(Estate.colors.ground).windowInsetsPadding(WindowInsets.statusBars).heightIn(min = 60.dp).padding(start = if (onBack == null) 20.dp else 4.dp, end = 8.dp),
        Arrangement.spacedBy(4.dp), Alignment.CenterVertically,
    ) {
        onBack?.let { BackButton(it) }
        Label(title, Modifier.weight(1f).semantics { heading() }, if (onBack == null) Type.screen else Type.title, lines = if (onBack == null) 1 else 2)
        actions()
    }
}

@Composable
fun Section(title: String, modifier: Modifier = Modifier, detail: String? = null, content: @Composable ColumnScope.() -> Unit) {
    Column(modifier.fillMaxWidth(), Arrangement.spacedBy(10.dp)) {
        Column {
            Label(title, Modifier.semantics { heading() }, Type.head)
            detail?.let { Soft(it, style = Type.small) }
        }
        content()
    }
}

/** Une surface posée sur le fond : un trait la sépare, jamais une ombre. */
@Composable
fun Sheet(modifier: Modifier = Modifier, inside: Dp = 16.dp, content: @Composable ColumnScope.() -> Unit) = Column(
    modifier.fillMaxWidth().clip(SurfaceShape).background(Estate.colors.surface).border(1.dp, Estate.colors.line, SurfaceShape).padding(inside),
    content = content,
)

@Composable
fun Rule(modifier: Modifier = Modifier) = Box(modifier.fillMaxWidth().size(width = Dp.Unspecified, height = 1.dp).background(Estate.colors.line))
