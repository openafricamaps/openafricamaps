package org.openafricamaps.estate.ui.account

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import org.openafricamaps.estate.BuildConfig
import org.openafricamaps.estate.LocalGraph
import org.openafricamaps.estate.data.Me
import org.openafricamaps.estate.data.OwnPlace
import org.openafricamaps.estate.maps.PlaceField
import org.openafricamaps.estate.problemOf
import org.openafricamaps.estate.ui.listing.BottomSheet
import org.openafricamaps.estate.ui.parts.Act
import org.openafricamaps.estate.ui.parts.Banner
import org.openafricamaps.estate.ui.parts.Bar
import org.openafricamaps.estate.ui.parts.Button
import org.openafricamaps.estate.ui.parts.Choice
import org.openafricamaps.estate.ui.parts.Field
import org.openafricamaps.estate.ui.parts.IconAct
import org.openafricamaps.estate.ui.parts.Label
import org.openafricamaps.estate.ui.parts.Rule
import org.openafricamaps.estate.ui.parts.Section
import org.openafricamaps.estate.ui.parts.Sheet
import org.openafricamaps.estate.ui.parts.Soft
import org.openafricamaps.estate.ui.parts.Switch
import org.openafricamaps.estate.ui.parts.Tag
import org.openafricamaps.estate.ui.parts.Tone
import org.openafricamaps.estate.ui.phoneText
import org.openafricamaps.estate.ui.theme.Estate
import org.openafricamaps.estate.ui.theme.Look
import org.openafricamaps.estate.ui.theme.PlateShape
import org.openafricamaps.estate.ui.theme.Sax
import org.openafricamaps.estate.ui.theme.SaxIcon
import org.openafricamaps.estate.ui.theme.Type

@Composable
fun AccountScreen(onSignIn: () -> Unit, onMine: () -> Unit, onPlaces: () -> Unit) {
    val graph = LocalGraph.current
    val scope = rememberCoroutineScope()
    val me = graph.session.me
    var editing by rememberSaveable { mutableStateOf(false) }
    var leaving by rememberSaveable { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    Column(Modifier.fillMaxSize().background(Estate.colors.ground)) {
        Bar("Compte")
        Column(Modifier.verticalScroll(rememberScrollState()).padding(20.dp, 4.dp, 20.dp, 32.dp), Arrangement.spacedBy(28.dp)) {
            if (me == null) {
                Sheet {
                    Label("Vous visitez sans compte", style = Type.head)
                    Soft("Connectez-vous pour publier, écrire et retrouver vos favoris sur un autre téléphone.", Modifier.padding(top = 4.dp, bottom = 14.dp))
                    Button("Me connecter", onSignIn, Modifier.fillMaxWidth(), icon = Sax.User)
                }
            } else {
                Row(horizontalArrangement = Arrangement.spacedBy(14.dp), verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.clip(PlateShape).background(Estate.colors.oliveWash).padding(14.dp)) { SaxIcon(if (me.kind == "agency") Sax.Briefcase else Sax.User, null, tint = Estate.colors.olive) }
                    Column(Modifier.weight(1f)) {
                        Label(me.name, style = Type.title, lines = 2)
                        Soft(phoneText(me.phone))
                    }
                    if (me.demo) Tag("Démo")
                }
                Sheet(inside = 0.dp) {
                    Entry(Sax.House2, "Mes annonces", "Publier, mettre en pause, conclure", onMine)
                    Rule()
                    Entry(Sax.Edit2, "Mon profil", if (me.whatsapp) "Joignable aussi sur WhatsApp" else "Nom, agence, WhatsApp") { editing = true }
                }
            }
            Sheet(inside = 0.dp) { Entry(Sax.Routing2, "Mes lieux", "Le travail, l'école : chaque fiche dira le trajet", onPlaces) }
            Section("Apparence") {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    for (pair in Look.entries.chunked(2)) Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        for (look in pair) Choice(look.label, graph.settings.look == look, { graph.set(graph.settings.copy(look = look)) }, Modifier.weight(1f), LOOKS[look], true)
                    }
                }
            }
            if (me != null) Column {
                Button("Me déconnecter", { scope.launch { busy = true; graph.signOut(); busy = false } }, Modifier.fillMaxWidth(), Act.LINE, Sax.Logout, busy)
                Button("Supprimer mon compte", { leaving = true }, Modifier.fillMaxWidth().padding(top = 4.dp), Act.BARE)
            }
            Soft("OAM-Estate ${BuildConfig.VERSION_NAME}, une démonstration d'OpenAfricaMaps. Cartes : © OpenStreetMap.", style = Type.small)
        }
    }
    if (editing && me != null) ProfileSheet(me) { editing = false }
    if (leaving) LeaveSheet { leaving = false }
}

private val LOOKS = mapOf(Look.SYSTEM to Sax.Mobile, Look.LIGHT to Sax.Sun1, Look.DARK to Sax.Moon, Look.BLACK to Sax.LampOn)

@Composable
private fun Entry(icon: Sax, title: String, detail: String, onClick: () -> Unit) {
    Row(Modifier.fillMaxWidth().clickable(role = Role.Button, onClick = onClick).heightIn(min = 64.dp).padding(16.dp, 10.dp), Arrangement.spacedBy(14.dp), Alignment.CenterVertically) {
        SaxIcon(icon, null, tint = Estate.colors.olive)
        Column(Modifier.weight(1f)) {
            Label(title, style = Type.strong)
            Soft(detail, style = Type.small)
        }
        SaxIcon(Sax.ArrowRight3, null, size = 20.dp, tint = Estate.colors.soft)
    }
}

@Composable
private fun ProfileSheet(me: Me, onClose: () -> Unit) {
    val graph = LocalGraph.current
    val scope = rememberCoroutineScope()
    var name by rememberSaveable { mutableStateOf(me.name) }
    var kind by rememberSaveable { mutableStateOf(me.kind) }
    var whatsapp by rememberSaveable { mutableStateOf(me.whatsapp) }
    var problem by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    BottomSheet("Mon profil", onClose) {
        Field(name, { name = it.take(60) }, if (kind == "agency") "Nom de l'agence" else "Votre nom", keyboard = KeyboardOptions(KeyboardCapitalization.Words))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Choice("Particulier", kind == "person", { kind = "person" }, Modifier.weight(1f), single = true)
            Choice("Agence", kind == "agency", { kind = "agency" }, Modifier.weight(1f), single = true)
        }
        Switch("Je réponds aussi sur WhatsApp", whatsapp, { whatsapp = it }, detail = "Avec le même numéro. Le bouton apparaît quand on demande votre téléphone.")
        problem?.let { Banner(it, Tone.STOP, icon = Sax.Warning2) }
        Button("Enregistrer", {
            scope.launch {
                busy = true
                problem = problemOf {
                    graph.session.update(graph.api.updateMe(name.trim(), kind, whatsapp))
                    onClose()
                }
                busy = false
            }
        }, Modifier.fillMaxWidth(), busy = busy, enabled = name.trim().length >= 2)
    }
}

@Composable
private fun LeaveSheet(onClose: () -> Unit) {
    val graph = LocalGraph.current
    val scope = rememberCoroutineScope()
    var problem by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    BottomSheet("Supprimer mon compte ?", onClose) {
        Soft("Vos annonces, leurs photos, vos favoris et vos messages seront effacés. On ne peut pas revenir en arrière.")
        problem?.let { Banner(it, Tone.STOP, icon = Sax.Warning2) }
        Button("Tout supprimer", {
            scope.launch {
                busy = true
                problem = problemOf {
                    graph.api.deleteMe()
                    graph.signedOut()
                    onClose()
                }
                busy = false
            }
        }, Modifier.fillMaxWidth(), Act.STOP, Sax.Trash, busy)
        Button("Garder mon compte", onClose, Modifier.fillMaxWidth(), Act.LINE)
    }
}

/** Les lieux de la personne. Ils ne quittent le téléphone que le temps de calculer un trajet. */
@Composable
fun PlacesScreen(onBack: () -> Unit) {
    val graph = LocalGraph.current
    var places by remember { mutableStateOf(graph.places.read()) }
    var found by remember { mutableStateOf<OwnPlace?>(null) }
    var name by rememberSaveable { mutableStateOf("") }
    fun keep(next: List<OwnPlace>) {
        places = next
        graph.places.write(next)
    }
    Column(Modifier.fillMaxSize().background(Estate.colors.ground).imePadding()) {
        Bar("Mes lieux", onBack)
        Column(Modifier.verticalScroll(rememberScrollState()).padding(20.dp, 4.dp, 20.dp, 32.dp), Arrangement.spacedBy(24.dp)) {
            Soft("Le travail, l'école des enfants, la famille : chaque fiche dira combien de minutes les séparent du bien. Ces lieux restent sur ce téléphone.")
            if (places.isNotEmpty()) Sheet(inside = 0.dp) {
                places.forEachIndexed { index, place ->
                    if (index > 0) Rule()
                    Row(Modifier.fillMaxWidth().padding(start = 16.dp, end = 4.dp, top = 6.dp, bottom = 6.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
                        SaxIcon(Sax.Location, null, tint = Estate.colors.olive)
                        Column(Modifier.weight(1f)) {
                            Label(place.name, style = Type.strong)
                            if (place.detail.isNotBlank()) Soft(place.detail, style = Type.small)
                        }
                        IconAct(Sax.Trash, "Retirer ${place.name}", { keep(places - place) }, tint = Estate.colors.soft)
                    }
                }
            }
            if (places.size >= 4) Soft("Quatre lieux au plus. Retirez-en un pour en ajouter un autre.") else Section("Ajouter un lieu") {
                PlaceField(graph.oam, "Chercher un lieu", { found = it; name = it.name })
                found?.let { place ->
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { for (short in listOf("Travail", "École", "Famille")) Choice(short, name == short, { name = short }, single = true) }
                    Field(name, { name = it.take(30) }, "Votre nom pour ce lieu")
                    Button("Garder « ${name.trim()} »", {
                        val detail = listOf(place.name, place.detail).filter { it.isNotBlank() && it != name.trim() }.joinToString(", ")
                        keep(places.filter { it.name != name.trim() } + OwnPlace(name.trim(), place.point, detail))
                        found = null
                    }, Modifier.fillMaxWidth(), enabled = name.isNotBlank())
                }
            }
        }
    }
}
