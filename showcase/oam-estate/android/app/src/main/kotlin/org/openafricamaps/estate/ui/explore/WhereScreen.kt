package org.openafricamaps.estate.ui.explore

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.openafricamaps.estate.LocalGraph
import org.openafricamaps.estate.data.Card
import org.openafricamaps.estate.data.LocalityHit
import org.openafricamaps.estate.data.OwnPlace
import org.openafricamaps.estate.maps.Found
import org.openafricamaps.estate.maps.PlaceField
import org.openafricamaps.estate.maps.rememberWhereAmI
import org.openafricamaps.estate.problemOf
import org.openafricamaps.estate.ui.parts.Act
import org.openafricamaps.estate.ui.parts.Banner
import org.openafricamaps.estate.ui.parts.Bar
import org.openafricamaps.estate.ui.parts.Bone
import org.openafricamaps.estate.ui.parts.Button
import org.openafricamaps.estate.ui.parts.Choice
import org.openafricamaps.estate.ui.parts.Field
import org.openafricamaps.estate.ui.parts.Label
import org.openafricamaps.estate.ui.parts.ListingLine
import org.openafricamaps.estate.ui.parts.Rule
import org.openafricamaps.estate.ui.parts.Section
import org.openafricamaps.estate.ui.parts.Sheet
import org.openafricamaps.estate.ui.parts.Soft
import org.openafricamaps.estate.ui.parts.Tone
import org.openafricamaps.estate.ui.plural
import org.openafricamaps.estate.ui.theme.ControlShape
import org.openafricamaps.estate.ui.theme.Estate
import org.openafricamaps.estate.ui.theme.Sax
import org.openafricamaps.estate.ui.theme.SaxIcon
import org.openafricamaps.estate.ui.theme.Type

/** Où chercher : un quartier, un numéro de plaque, un temps de trajet ou une zone à dessiner. */
@Composable
fun WhereScreen(model: ExploreModel, onDraw: () -> Unit, onListing: (String) -> Unit, onDone: () -> Unit, onBack: () -> Unit) {
    val graph = LocalGraph.current
    val scope = rememberCoroutineScope()
    var typed by rememberSaveable { mutableStateOf("") }
    var hits by remember { mutableStateOf<List<LocalityHit>?>(null) }
    var numbered by remember { mutableStateOf<Card?>(null) }
    var problem by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf<String?>(null) }
    var all by rememberSaveable { mutableStateOf(false) }

    LaunchedEffect(typed) {
        delay(if (typed.isEmpty()) 0 else 280)
        problem = problemOf {
            numbered = listingNumber(typed)?.let { graph.api.numbered(it) }
            hits = model.localities(typed.trim())
        }
    }
    fun go(key: String, ask: suspend () -> String?) {
        if (busy != null) return
        busy = key
        scope.launch {
            problem = ask()
            busy = null
            if (problem == null) onDone()
        }
    }

    Column(Modifier.fillMaxSize().background(Estate.colors.ground).imePadding()) {
        Bar("Où cherchez-vous ?", onBack)
        Column(Modifier.verticalScroll(rememberScrollState()).padding(20.dp, 4.dp, 20.dp, 32.dp), Arrangement.spacedBy(24.dp)) {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Field(typed, { typed = it }, "Quartier ou numéro d'annonce", keyboard = KeyboardOptions(imeAction = ImeAction.Search))
                problem?.let { Banner(it, Tone.STOP, icon = Sax.Warning2) }
                numbered?.let { card -> Sheet(inside = 0.dp) { ListingLine(card, onOpen = { onListing(card.id) }) } }
                when (val found = hits) {
                    null -> if (problem == null) repeat(4) { Bone(Modifier.fillMaxWidth().height(52.dp)) }
                    else -> if (found.isEmpty()) {
                        if (numbered == null) Soft(if (typed.isEmpty()) "Aucun quartier n'a d'annonce pour l'instant." else "Aucun quartier de ce nom n'a d'annonce. Vérifiez l'écriture, ou cherchez autour d'un lieu plus bas.")
                    } else {
                        Sheet(inside = 0.dp) {
                            // Six quartiers d'abord : les autres façons de chercher restent visibles.
                            val shown = if (typed.isEmpty() && !all) found.take(6) else found
                            shown.forEachIndexed { index, hit ->
                                if (index > 0) Rule()
                                Hit(hit, busy == hit.id) { go(hit.id) { model.useLocality(hit) } }
                            }
                            if (shown.size < found.size) {
                                Rule()
                                Button("Voir les ${found.size} quartiers", { all = true }, Modifier.fillMaxWidth(), Act.BARE)
                            }
                        }
                    }
                }
            }
            Travel(busy == "travel") { place, minutes, mode -> go("travel") { model.useTravel(place.point, place.name, minutes, mode) } }
            Section("Dessiner la zone", detail = "Entourez au doigt les rues qui vous plaisent.") {
                Button("Dessiner sur la carte", onDraw, Modifier.fillMaxWidth(), Act.LINE, Sax.Brush2)
            }
        }
    }
}

@Composable
private fun Hit(hit: LocalityHit, busy: Boolean, onClick: () -> Unit) {
    Row(Modifier.fillMaxWidth().clickable(role = Role.Button, onClick = onClick).heightIn(min = 56.dp).padding(horizontal = 14.dp, vertical = 8.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
        SaxIcon(Sax.Location, null, size = 22.dp, tint = Estate.colors.soft)
        Column(Modifier.weight(1f)) {
            Label(hit.name, style = Type.strong)
            Soft(hit.area, style = Type.small)
        }
        if (busy) Soft("…") else Soft(plural(hit.count, "bien"), style = Type.small)
    }
}

/** « À vingt minutes de moto de mon travail » : la vraie question de beaucoup de gens. */
@Composable
private fun Travel(busy: Boolean, onSearch: (OwnPlace, Int, String) -> Unit) {
    val graph = LocalGraph.current
    var places by remember { mutableStateOf(graph.places.read()) }
    var place by remember { mutableStateOf(places.firstOrNull()) }
    var minutes by rememberSaveable { mutableIntStateOf(20) }
    var mode by rememberSaveable { mutableStateOf("motorcycle") }
    var problem by remember { mutableStateOf<String?>(null) }
    val whereAmI = rememberWhereAmI { found ->
        problem = if (found is Found.Here) null else "Position introuvable. Cherchez plutôt le lieu par son nom."
        if (found is Found.Here) place = OwnPlace("ma position", found.point)
    }
    Section("À quelques minutes d'un lieu", detail = "Le travail, l'école, la famille.") {
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            for (own in places) Choice(own.name, place == own, { place = own }, single = true)
            Choice("Ma position", place?.name == "ma position", whereAmI, icon = Sax.Gps, single = true)
        }
        PlaceField(graph.oam, "Un autre lieu", { found ->
            place = found
            // Gardé sur le téléphone : la fiche d'un bien s'en sert pour dire le trajet.
            places = (listOf(found) + places.filter { it.name != found.name }).take(4).also(graph.places::write)
        })
        problem?.let { Label(it, style = Type.small, color = Estate.colors.stop) }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Choice("À moto", mode == "motorcycle", { mode = "motorcycle" }, single = true)
            Choice("En voiture", mode == "driving", { mode = "driving" }, icon = Sax.Car, single = true)
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            for (choice in listOf(10, 20, 30, 45)) Choice("$choice min", minutes == choice, { minutes = choice }, single = true)
        }
        Button(
            place?.let { "À $minutes min de ${it.name}" } ?: "Choisissez d'abord un lieu",
            { place?.let { onSearch(it, minutes, mode) } }, Modifier.fillMaxWidth().clip(ControlShape), busy = busy, enabled = place != null,
        )
    }
}
