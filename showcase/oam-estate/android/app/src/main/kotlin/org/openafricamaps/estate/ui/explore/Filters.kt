package org.openafricamaps.estate.ui.explore

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.openafricamaps.estate.data.Search
import org.openafricamaps.estate.ui.FEATURES
import org.openafricamaps.estate.ui.KINDS
import org.openafricamaps.estate.ui.parts.Act
import org.openafricamaps.estate.ui.parts.Button
import org.openafricamaps.estate.ui.parts.Choice
import org.openafricamaps.estate.ui.parts.Label
import org.openafricamaps.estate.ui.parts.NumberField
import org.openafricamaps.estate.ui.parts.Rule
import org.openafricamaps.estate.ui.parts.Section
import org.openafricamaps.estate.ui.parts.Switch
import org.openafricamaps.estate.ui.plural
import org.openafricamaps.estate.ui.theme.Estate
import org.openafricamaps.estate.ui.theme.Type

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun FiltersSheet(model: ExploreModel, onClose: () -> Unit) {
    val state = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val scope = rememberCoroutineScope()
    ModalBottomSheet(onClose, sheetState = state, containerColor = Estate.colors.ground, tonalElevation = 0.dp) {
        FiltersForm(model.search, model::count) { next ->
            model.change(next)
            scope.launch { state.hide() }.invokeOnCompletion { onClose() }
        }
    }
}

/** Les réglages, et combien de biens il resterait : on le sait avant de valider. */
@Composable
fun FiltersForm(start: Search, count: suspend (Search) -> Int?, onApply: (Search) -> Unit) {
    var draft by remember { mutableStateOf(start) }
    var found by remember { mutableStateOf<Int?>(null) }
    LaunchedEffect(draft) {
        found = null
        delay(350)
        found = count(draft)
    }
    val rent = draft.deal == "rent"
    val lived = draft.kinds.isEmpty() || draft.kinds.any { it != "land" }
    Column(Modifier.windowInsetsPadding(WindowInsets.navigationBars)) {
        Row(Modifier.fillMaxWidth().padding(start = 20.dp, end = 8.dp, bottom = 4.dp), Arrangement.SpaceBetween, Alignment.CenterVertically) {
            Label("Filtres", style = Type.title)
            if (draft.filters > 0) Button("Tout retirer", { draft = draft.cleared() }, act = Act.BARE)
        }
        Column(Modifier.weight(1f, false).verticalScroll(rememberScrollState()).padding(20.dp, 12.dp, 20.dp, 24.dp), Arrangement.spacedBy(26.dp)) {
            Section("Type de bien") {
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    for (kind in KINDS) Choice(kind.name, kind.key in draft.kinds, { draft = draft.copy(kinds = draft.kinds.flip(kind.key)) }, icon = kind.icon)
                }
            }
            Section(if (rent) "Loyer par mois" else "Prix") {
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    NumberField(draft.priceMin, { draft = draft.copy(priceMin = it) }, "Au moins", Modifier.weight(1f), "F")
                    NumberField(draft.priceMax, { draft = draft.copy(priceMax = it) }, "Au plus", Modifier.weight(1f), "F")
                }
            }
            Section("Surface") {
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    NumberField(draft.surfaceMin?.toLong(), { draft = draft.copy(surfaceMin = it?.toInt()) }, "Au moins", Modifier.weight(1f), "m²", most = 7)
                    NumberField(draft.surfaceMax?.toLong(), { draft = draft.copy(surfaceMax = it?.toInt()) }, "Au plus", Modifier.weight(1f), "m²", most = 7)
                }
            }
            if (lived) Section("Pièces") {
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Choice("Toutes", draft.rooms == null, { draft = draft.copy(rooms = null) }, single = true)
                    for (rooms in 2..5) Choice("$rooms et plus", draft.rooms == rooms, { draft = draft.copy(rooms = rooms) }, single = true)
                }
            }
            Section("Qui publie") {
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    for ((key, name) in listOf(null to "Tout le monde", "person" to "Sans agence", "agency" to "Une agence")) {
                        Choice(name, draft.owners == key, { draft = draft.copy(owners = key) }, single = true)
                    }
                }
            }
            Column {
                if (rent && lived) Switch("Meublé", draft.furnished, { draft = draft.copy(furnished = it) })
                if (!rent) Switch("Avec titre foncier", draft.titled, { draft = draft.copy(titled = it) }, detail = "Le papier le plus sûr. Demandez toujours à le voir.")
            }
            Section("Équipement", detail = "Le bien doit avoir tout ce que vous cochez.") {
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    for (feature in FEATURES) Choice(feature.name, feature.key in draft.features, { draft = draft.copy(features = draft.features.flip(feature.key)) }, icon = feature.icon)
                }
            }
        }
        Rule()
        Button(
            when (found) {
                null -> "Voir les biens"
                0 -> "Aucun bien, voir quand même"
                else -> "Voir ${plural(found!!, "bien")}"
            },
            { onApply(draft) }, Modifier.fillMaxWidth().background(Estate.colors.ground).padding(20.dp, 12.dp),
        )
    }
}

private fun Set<String>.flip(key: String) = if (key in this) this - key else this + key
