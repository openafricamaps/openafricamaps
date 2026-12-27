package org.openafricamaps.estate.ui.theme

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.text.BasicText
import androidx.compose.material3.LocalContentColor
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.text.PlatformTextStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import org.openafricamaps.estate.R

private val linear = FontFamily(Font(R.font.iconsax_linear))
private val bold = FontFamily(Font(R.font.iconsax_bold))

/** Les icônes Iconsax de l'application, et leurs codes dans les deux polices réduites. */
enum class Sax(val linear: Int, val bold: Int) {
    Add(0xE907, 0xE907),
    AddSquare(0xE90A, 0xE90A),
    ArrowDown1(0xE92D, 0xE92D),
    ArrowLeft1(0xE930, 0xE930),
    ArrowRight3(0xE936, 0xE936),
    Box1(0xE970, 0xE970),
    Briefcase(0xE977, 0xE977),
    Brush2(0xE97E, 0xE97E),
    Building(0xE985, 0xE985),
    Building4(0xE987, 0xE987),
    Buildings2(0xE989, 0xE989),
    Calendar1(0xE990, 0xE990),
    Call(0xE998, 0xE998),
    Camera(0xE9A1, 0xE9A1),
    Car(0xE9A5, 0xE9A5),
    Clock(0xE9C6, 0xE9C6),
    CloseCircle(0xE9C8, 0xE9C8),
    DocumentText(0xEA1F, 0xEA23),
    Drop(0xEA28, 0xEA2C),
    Edit2(0xEA2A, 0xEA2E),
    Export1(0xEA3E, 0xEA42),
    Eye(0xEA42, 0xEA46),
    Flag(0xEA50, 0xEA54),
    Flash1(0xEA53, 0xEA57),
    Gallery(0xEA6A, 0xEA6E),
    GalleryAdd(0xEA6B, 0xEA6F),
    Gps(0xEA80, 0xEA84),
    Heart(0xEA98, 0xEA9C),
    Home2(0xEAA8, 0xEAAC),
    House2(0xEAAF, 0xEAB3),
    InfoCircle(0xEAB5, 0xEAB9),
    Key(0xEABA, 0xEABE),
    LampOn(0xEAC1, 0xEAC5),
    Location(0xEAD3, 0xEAD7),
    Lock1(0xEADA, 0xEADE),
    Logout(0xEADF, 0xEAE3),
    Map1(0xEAE7, 0xEAEB),
    Maximize3(0xEAEF, 0xEAF3),
    Message(0xEAF8, 0xEAFC),
    Messages2(0xEB06, 0xEB0A),
    Minus(0xEB15, 0xEB1B),
    Mobile(0xEB1A, 0xEB20),
    Moon(0xEB2C, 0xEB32),
    More(0xEB2D, 0xEB33),
    Pause(0xEB5A, 0xEB60),
    Play(0xEB68, 0xEB6E),
    Refresh2(0xEB9D, 0xEBA3),
    Routing2(0xEBAD, 0xEBB3),
    RowVertical(0xEBAF, 0xEBB5),
    SearchNormal1(0xEBC3, 0xEBC9),
    SecurityUser(0xEBCE, 0xEBD4),
    Send1(0xEBD0, 0xEBD6),
    Setting4(0xEBD7, 0xEBDD),
    ShieldTick(0xEBE2, 0xEBE8),
    Shop(0xEBE4, 0xEBEA),
    Slash(0xEBF3, 0xEBF9),
    Sun1(0xEC15, 0xEC1B),
    TickCircle(0xEC2A, 0xEC30),
    TickSquare(0xEC30, 0xEC36),
    Timer1(0xEC32, 0xEC38),
    Trash(0xEC3C, 0xEC42),
    Tree(0xEC3E, 0xEC44),
    User(0xEC4A, 0xEC50),
    WalletMoney(0xEC73, 0xEC7C),
    Warning2(0xEC76, 0xEC7F),
    Wifi(0xEC7B, 0xEC84),
    Wind(0xEC7D, 0xEC86),
}

/** Une icône. Sans [description], un lecteur d'écran passe : le texte à côté suffit. */
@Composable
fun SaxIcon(icon: Sax, description: String?, modifier: Modifier = Modifier, size: Dp = 24.dp, filled: Boolean = false, tint: Color = LocalContentColor.current) {
    // La taille suit l'écran, pas le réglage du texte : une icône trop grande casse sa ligne.
    val points = with(LocalDensity.current) { size.toSp() }
    Box(
        modifier.size(size).clearAndSetSemantics {
            if (description != null) {
                contentDescription = description
                role = Role.Image
            }
        },
        contentAlignment = Alignment.Center,
    ) {
        BasicText(
            Char(if (filled) icon.bold else icon.linear).toString(),
            style = TextStyle(color = tint, fontSize = points, lineHeight = points, fontFamily = if (filled) bold else linear, platformStyle = PlatformTextStyle(includeFontPadding = false)),
        )
    }
}
