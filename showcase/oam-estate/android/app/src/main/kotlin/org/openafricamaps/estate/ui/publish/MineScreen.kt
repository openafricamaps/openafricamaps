package org.openafricamaps.estate.ui.publish

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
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
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.LifecycleResumeEffect
import kotlinx.coroutines.launch
import org.openafricamaps.estate.LocalGraph
import org.openafricamaps.estate.data.Card
import org.openafricamaps.estate.data.Listing
import org.openafricamaps.estate.problemOf
import org.openafricamaps.estate.ui.STATUS
import org.openafricamaps.estate.ui.dayText
import org.openafricamaps.estate.ui.listing.BottomSheet
import org.openafricamaps.estate.ui.parts.Act
import org.openafricamaps.estate.ui.parts.Banner
import org.openafricamaps.estate.ui.parts.Bar
import org.openafricamaps.estate.ui.parts.Bone
import org.openafricamaps.estate.ui.parts.Button
import org.openafricamaps.estate.ui.parts.CardBone
import org.openafricamaps.estate.ui.parts.Label
import org.openafricamaps.estate.ui.parts.ListingLine
import org.openafricamaps.estate.ui.parts.Notice
import org.openafricamaps.estate.ui.parts.Rule
import org.openafricamaps.estate.ui.parts.Sheet
import org.openafricamaps.estate.ui.parts.Soft
import org.openafricamaps.estate.ui.parts.Tag
import org.openafricamaps.estate.ui.parts.Tone
import org.openafricamaps.estate.ui.theme.Estate
import org.openafricamaps.estate.ui.theme.Sax
import org.openafricamaps.estate.ui.theme.Type

private fun tone(status: String) = when (status) {
    "published" -> Tone.OLIVE
    "rejected", "suspended", "expired" -> Tone.BANCO
    else -> Tone.PLAIN
}

/** Mes annonces, celles qui attendent quelque chose de moi en premier. */
@Composable
fun MineScreen(onBack: (() -> Unit)?, onNew: () -> Unit, onEdit: (String) -> Unit, onListing: (String) -> Unit) {
    val graph = LocalGraph.current
    var cards by remember { mutableStateOf<List<Card>?>(null) }
    var problem by remember { mutableStateOf<String?>(null) }
    var round by remember { mutableIntStateOf(0) }
    var managed by rememberSaveable { mutableStateOf<String?>(null) }
    LifecycleResumeEffect(Unit) {
        round++
        onPauseOrDispose {}
    }
    LaunchedEffect(round) { problem = problemOf { cards = graph.api.mine().sortedBy { if (it.status in setOf("rejected", "draft", "expired")) 0 else if (it.status == "closed") 2 else 1 } } }
    Column(Modifier.fillMaxSize().background(Estate.colors.ground)) {
        Bar("Mes annonces", onBack)
        val found = cards
        LazyColumn(contentPadding = PaddingValues(16.dp, 4.dp, 16.dp, 24.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
            when {
                found == null && problem != null -> item { Notice(Sax.Wifi, "Vos annonces n'arrivent pas", problem!!, action = "Réessayer", onAction = { problem = null; round++ }) }
                found == null -> items(2) { CardBone() }
                found.isEmpty() -> item { Notice(Sax.House2, "Rien de publié", "Un appartement, une boutique, un terrain : comptez cinq minutes et quelques photos.", action = "Publier un bien", onAction = onNew) }
                else -> {
                    item { Button("Publier un bien", onNew, Modifier.fillMaxWidth(), icon = Sax.Add) }
                    items(found, { it.id }) { card ->
                        Sheet(Modifier.animateItem(), 0.dp) {
                            ListingLine(card, onOpen = { if (card.status in setOf("draft", "rejected")) onEdit(card.id) else onListing(card.id) })
                            Rule()
                            Row(Modifier.fillMaxWidth().padding(start = 14.dp, end = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                                Row(Modifier.weight(1f), Arrangement.spacedBy(10.dp), Alignment.CenterVertically) {
                                    Tag(STATUS[card.status] ?: card.status, tone = tone(card.status))
                                    Soft("n° ${card.number}", style = Type.small)
                                }
                                Button(if (card.status == "draft") "Reprendre" else "Gérer", { if (card.status == "draft") onEdit(card.id) else managed = card.id }, act = Act.BARE)
                            }
                        }
                    }
                }
            }
        }
    }
    managed?.let { id -> ManageSheet(id, { managed = null; round++ }, onEdit, onListing) }
}

/** Ce qu'une annonce a donné, et ce qu'on peut en faire. */
@Composable
private fun ManageSheet(id: String, onClose: () -> Unit, onEdit: (String) -> Unit, onListing: (String) -> Unit) {
    val graph = LocalGraph.current
    val scope = rememberCoroutineScope()
    var listing by remember { mutableStateOf<Listing?>(null) }
    var problem by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf<String?>(null) }
    var deleting by remember { mutableStateOf(false) }
    LaunchedEffect(id) { problem = problemOf { listing = graph.api.listing(id) } }
    fun act(action: String) {
        if (busy != null) return
        busy = action
        scope.launch {
            problem = problemOf { listing = graph.api.act(id, action) }
            busy = null
        }
    }
    val found = listing
    BottomSheet(found?.card?.let { "Annonce n° ${it.number}" } ?: "Annonce", onClose) {
        problem?.let { Banner(it, Tone.STOP, icon = Sax.Warning2) }
        if (found == null) {
            if (problem == null) repeat(3) { Bone(Modifier.fillMaxWidth().padding(vertical = 24.dp)) }
            return@BottomSheet
        }
        val mine = found.mine ?: return@BottomSheet
        val status = found.card.status
        if (deleting) {
            Soft("L'annonce, ses photos et ses échanges disparaissent. On ne peut pas revenir en arrière. Si le bien est pris, dites plutôt qu'il est conclu.")
            Button("Supprimer pour toujours", {
                scope.launch {
                    busy = "delete"
                    problem = problemOf { graph.api.delete(id); onClose() }
                    busy = null
                }
            }, Modifier.fillMaxWidth(), Act.STOP, Sax.Trash, busy == "delete")
            Button("Garder l'annonce", { deleting = false }, Modifier.fillMaxWidth(), Act.LINE)
            return@BottomSheet
        }
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
            Tag(STATUS[status] ?: status, tone = tone(status))
            if (status == "published") mine.expiresAt?.let { Soft("jusqu'au ${dayText(it)}", style = Type.small) }
        }
        if (mine.reviewNote.isNotBlank()) Banner("La relecture demande : ${mine.reviewNote}", Tone.BANCO, icon = Sax.Edit2)
        if (status != "pending") Row(Modifier.fillMaxWidth()) {
            for ((name, count) in listOf("lectures" to mine.views, "appels" to mine.calls, "favoris" to mine.favorites)) Column(Modifier.weight(1f)) {
                Label("$count", style = Type.screen)
                Soft(name, style = Type.small)
            }
        }
        if (status in setOf("published", "expired")) Button(if (status == "expired") "Remettre en ligne" else "Prolonger", { act("renew") }, Modifier.fillMaxWidth(), if (status == "expired") Act.MAIN else Act.LINE, Sax.Refresh2, busy == "renew")
        if (status == "published") Button("Mettre en pause", { act("pause") }, Modifier.fillMaxWidth(), Act.LINE, Sax.Pause, busy == "pause")
        if (status == "paused") Button("Remettre en ligne", { act("resume") }, Modifier.fillMaxWidth(), icon = Sax.Play, busy = busy == "resume")
        if (status in setOf("published", "paused", "expired")) Button(if (found.card.deal == "rent") "Le bien est loué" else "Le bien est vendu", { act("close") }, Modifier.fillMaxWidth(), Act.LINE, Sax.TickCircle, busy == "close")
        if (status != "closed") Button("Modifier", { onClose(); onEdit(id) }, Modifier.fillMaxWidth(), Act.LINE, Sax.Edit2)
        Button("Voir la fiche", { onClose(); onListing(id) }, Modifier.fillMaxWidth(), Act.LINE, Sax.Eye)
        Button("Supprimer", { deleting = true }, Modifier.fillMaxWidth(), Act.BARE)
    }
}
