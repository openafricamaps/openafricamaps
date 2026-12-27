package org.openafricamaps.estate.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.PlatformTextStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.LineHeightStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.serialization.Serializable
import org.openafricamaps.estate.R

@Serializable
enum class Look(val label: String) { SYSTEM("Automatique"), LIGHT("Clair"), DARK("Sombre"), BLACK("Noir") }

/** Overpass vient des panneaux routiers : faite pour se lire de loin, sur une plaque. */
private val overpass = FontFamily(
    Font(R.font.overpass_400, FontWeight.Normal),
    Font(R.font.overpass_600, FontWeight.SemiBold),
    Font(R.font.overpass_700, FontWeight.Bold),
    Font(R.font.overpass_800, FontWeight.ExtraBold),
)

private fun text(size: Int, line: Int, weight: FontWeight = FontWeight.Normal, tight: Boolean = false) = TextStyle(
    fontFamily = overpass,
    fontWeight = weight,
    fontSize = size.sp,
    lineHeight = line.sp,
    letterSpacing = if (tight) (-0.01 * size).sp else 0.sp,
    // Des chiffres de même largeur : les prix s'alignent.
    fontFeatureSettings = "tnum",
    platformStyle = PlatformTextStyle(includeFontPadding = false),
    lineHeightStyle = LineHeightStyle(LineHeightStyle.Alignment.Center, LineHeightStyle.Trim.None),
)

object Type {
    val screen = text(28, 34, FontWeight.ExtraBold, tight = true)
    val title = text(21, 27, FontWeight.Bold, tight = true)
    val head = text(17, 23, FontWeight.Bold)
    val body = text(16, 24)
    val strong = text(16, 24, FontWeight.SemiBold)
    val small = text(14, 20)
    val smallStrong = text(14, 20, FontWeight.SemiBold)
}

private val LocalColors = staticCompositionLocalOf { LightColors }

object Estate {
    val colors: EstateColors @Composable @ReadOnlyComposable get() = LocalColors.current
}

val PlateShape = RoundedCornerShape(5.dp)
val ControlShape = RoundedCornerShape(8.dp)
val SurfaceShape = RoundedCornerShape(12.dp)

@Composable
fun EstateTheme(look: Look = Look.SYSTEM, content: @Composable () -> Unit) {
    val colors = when (look) {
        Look.LIGHT -> LightColors
        Look.DARK -> DarkColors
        Look.BLACK -> BlackColors
        Look.SYSTEM -> if (isSystemInDarkTheme()) DarkColors else LightColors
    }
    EstateTheme(colors, content)
}

@Composable
fun EstateTheme(colors: EstateColors, content: @Composable () -> Unit) {
    val base = if (colors.dark) darkColorScheme() else lightColorScheme()
    // Le champ de recherche du SDK et les composants Material suivent les mêmes couleurs.
    val scheme = base.copy(
        primary = colors.olive, onPrimary = colors.oliveInk, primaryContainer = colors.oliveWash, onPrimaryContainer = colors.ink,
        secondary = colors.olive, onSecondary = colors.oliveInk, secondaryContainer = colors.oliveWash, onSecondaryContainer = colors.ink,
        tertiary = colors.banco, onTertiary = colors.ground, tertiaryContainer = colors.bancoWash, onTertiaryContainer = colors.ink,
        background = colors.ground, onBackground = colors.ink, surface = colors.surface, onSurface = colors.ink,
        surfaceVariant = colors.sunk, onSurfaceVariant = colors.soft, surfaceTint = Color.Transparent,
        surfaceContainerLowest = colors.surface, surfaceContainerLow = colors.surface, surfaceContainer = colors.surface,
        surfaceContainerHigh = colors.surface, surfaceContainerHighest = colors.sunk,
        outline = colors.field, outlineVariant = colors.line, error = colors.stop, onError = colors.stopInk,
        errorContainer = colors.stopWash, onErrorContainer = colors.ink, inverseSurface = colors.ink, inverseOnSurface = colors.ground, inversePrimary = colors.plateLine,
    )
    val type = Typography(
        displaySmall = Type.screen, headlineSmall = Type.title, titleLarge = Type.title, titleMedium = Type.head, titleSmall = Type.smallStrong,
        bodyLarge = Type.body, bodyMedium = Type.body, bodySmall = Type.small, labelLarge = Type.strong, labelMedium = Type.smallStrong, labelSmall = Type.small,
    )
    MaterialTheme(scheme, shapes = Shapes(PlateShape, ControlShape, ControlShape, SurfaceShape, SurfaceShape), typography = type) {
        CompositionLocalProvider(LocalColors provides colors, LocalContentColor provides colors.ink, LocalTextStyle provides Type.body, content = content)
    }
}
