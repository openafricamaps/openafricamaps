package org.openafricamaps.estate.ui.listing

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import org.openafricamaps.estate.LocalGraph
import org.openafricamaps.estate.data.Listing
import org.openafricamaps.estate.problemOf
import org.openafricamaps.estate.ui.REASONS
import org.openafricamaps.estate.ui.parts.Banner
import org.openafricamaps.estate.ui.parts.Button
import org.openafricamaps.estate.ui.parts.Choice
import org.openafricamaps.estate.ui.parts.Field
import org.openafricamaps.estate.ui.parts.Label
import org.openafricamaps.estate.ui.parts.Soft
import org.openafricamaps.estate.ui.parts.Tone
import org.openafricamaps.estate.ui.theme.Estate
import org.openafricamaps.estate.ui.theme.Sax
import org.openafricamaps.estate.ui.theme.Type

/** Un feuillet qui monte du bas, pour une seule chose à faire. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun BottomSheet(title: String, onClose: () -> Unit, content: @Composable ColumnScope.() -> Unit) {
    ModalBottomSheet(onClose, sheetState = rememberModalBottomSheetState(true), containerColor = Estate.colors.ground, tonalElevation = 0.dp) {
        Column(Modifier.verticalScroll(rememberScrollState()).padding(20.dp, 0.dp, 20.dp, 20.dp).navigationBarsPadding().imePadding(), Arrangement.spacedBy(14.dp)) {
            Label(title, style = Type.title)
            content()
        }
    }
}

/** Le premier message. Les suivants se lisent dans Messages. */
@Composable
fun WriteSheet(listing: Listing, onSignIn: () -> Unit, onClose: () -> Unit, onThread: (String) -> Unit) {
    val graph = LocalGraph.current
    val scope = rememberCoroutineScope()
    var text by rememberSaveable { mutableStateOf("Bonjour, ce bien est-il encore disponible ? J'aimerais le visiter.") }
    var problem by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    BottomSheet("Écrire à ${listing.owner.name}", onClose) {
        Soft("À propos de l'annonce n° ${listing.card.number}.", style = Type.small)
        Field(text, { text = it }, "Votre message", lines = 4, keyboard = KeyboardOptions(KeyboardCapitalization.Sentences))
        problem?.let { Banner(it, Tone.STOP, icon = Sax.Warning2) }
        Button("Envoyer", {
            if (graph.session.me == null) onSignIn() else scope.launch {
                busy = true
                problem = problemOf {
                    val thread = graph.api.write(listing.card.id, text.trim())
                    onClose()
                    onThread(thread.conversation.id)
                }
                busy = false
            }
        }, Modifier.fillMaxWidth(), icon = Sax.Send1, busy = busy, enabled = text.isNotBlank())
    }
}

@Composable
fun ReportSheet(listing: Listing, onSignIn: () -> Unit, onClose: () -> Unit) {
    val graph = LocalGraph.current
    val scope = rememberCoroutineScope()
    var reason by rememberSaveable { mutableStateOf<String?>(null) }
    var details by rememberSaveable { mutableStateOf("") }
    var problem by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    var sent by remember { mutableStateOf(false) }
    BottomSheet(if (sent) "Merci" else "Que se passe-t-il ?", onClose) {
        if (sent) {
            Soft("Notre équipe va regarder cette annonce. La personne qui publie ne saura pas que cela vient de vous.")
            Button("Fermer", onClose, Modifier.fillMaxWidth())
            return@BottomSheet
        }
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            for ((key, name) in REASONS) Choice(name, reason == key, { reason = key }, Modifier.fillMaxWidth(), single = true)
        }
        Field(details, { details = it.take(500) }, "Précisions, si vous voulez", lines = 2)
        problem?.let { Banner(it, Tone.STOP, icon = Sax.Warning2) }
        Button(if (graph.session.me == null) "Se connecter pour signaler" else "Envoyer", {
            if (graph.session.me == null) onSignIn() else scope.launch {
                busy = true
                problem = problemOf {
                    graph.api.report(listing.card.id, reason!!, details.trim())
                    sent = true
                }
                busy = false
            }
        }, Modifier.fillMaxWidth(), busy = busy, enabled = reason != null)
    }
}
