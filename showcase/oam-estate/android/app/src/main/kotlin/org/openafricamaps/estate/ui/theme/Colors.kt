package org.openafricamaps.estate.ui.theme

import androidx.compose.runtime.Immutable
import androidx.compose.ui.graphics.Color

/** Les couleurs de l'enseigne. Aucun écran n'en écrit une autre. */
@Immutable
data class EstateColors(
    val dark: Boolean,
    /** Le fond de l'écran, une surface posée dessus, et un creux. */
    val ground: Color,
    val surface: Color,
    val sunk: Color,
    val ink: Color,
    val soft: Color,
    val line: Color,
    /** Le bord d'un champ ou d'un bouton : 3:1 sur le fond. */
    val field: Color,
    /** Agir. */
    val olive: Color,
    val oliveInk: Color,
    val oliveWash: Color,
    /** La plaque émaillée : numéros et prix. */
    val plate: Color,
    val plateInk: Color,
    val plateLine: Color,
    /** Le banco : ce qui mérite un regard, comme un prix qui baisse. */
    val banco: Color,
    val bancoWash: Color,
    val stop: Color,
    val stopInk: Color,
    val stopWash: Color,
)

val LightColors = EstateColors(
    dark = false,
    ground = Color(0xFFF4F5F0),
    surface = Color(0xFFFFFFFF),
    sunk = Color(0xFFE9EBE2),
    ink = Color(0xFF1E2118),
    soft = Color(0xFF5A5F50),
    line = Color(0xFFD9DCCF),
    field = Color(0xFF868C78),
    olive = Color(0xFF4F5B2A),
    oliveInk = Color(0xFFFBFBF2),
    oliveWash = Color(0xFFE6EAD4),
    plate = Color(0xFF4F5B2A),
    plateInk = Color(0xFFFBFBF2),
    plateLine = Color(0xFFA9B67C),
    banco = Color(0xFF9C4A24),
    bancoWash = Color(0xFFF7E5DA),
    stop = Color(0xFFA3271F),
    stopInk = Color(0xFFFFFFFF),
    stopWash = Color(0xFFFAE3DF),
)

val DarkColors = EstateColors(
    dark = true,
    ground = Color(0xFF14160F),
    surface = Color(0xFF1C1F16),
    sunk = Color(0xFF262A1E),
    ink = Color(0xFFECEDE2),
    soft = Color(0xFFA9AE9B),
    line = Color(0xFF34392A),
    field = Color(0xFF777D69),
    olive = Color(0xFFC2CE8F),
    oliveInk = Color(0xFF1A1D10),
    oliveWash = Color(0xFF2C331B),
    plate = Color(0xFF55622E),
    plateInk = Color(0xFFFBFBF2),
    plateLine = Color(0xFF96A567),
    banco = Color(0xFFE59B75),
    bancoWash = Color(0xFF3A2418),
    stop = Color(0xFFF0948A),
    stopInk = Color(0xFF2A0B08),
    stopWash = Color(0xFF3D1A16),
)

/** Un vrai noir, pour les écrans OLED : la nuit, la batterie dure plus longtemps. */
val BlackColors = DarkColors.copy(
    ground = Color(0xFF000000),
    surface = Color(0xFF0E100A),
    sunk = Color(0xFF1B1E14),
    line = Color(0xFF2C3022),
)
