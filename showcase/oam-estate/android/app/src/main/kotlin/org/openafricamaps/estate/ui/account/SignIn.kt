package org.openafricamaps.estate.ui.account

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardActions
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
import androidx.compose.ui.Modifier
import androidx.compose.ui.autofill.ContentType
import androidx.compose.ui.semantics.contentType
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.openafricamaps.estate.LocalGraph
import org.openafricamaps.estate.data.CodeSent
import org.openafricamaps.estate.data.Refused
import org.openafricamaps.estate.problemOf
import org.openafricamaps.estate.ui.parts.Act
import org.openafricamaps.estate.ui.parts.Banner
import org.openafricamaps.estate.ui.parts.Bar
import org.openafricamaps.estate.ui.parts.Button
import org.openafricamaps.estate.ui.parts.Choice
import org.openafricamaps.estate.ui.parts.Field
import org.openafricamaps.estate.ui.parts.Label
import org.openafricamaps.estate.ui.parts.Soft
import org.openafricamaps.estate.ui.parts.Tone
import org.openafricamaps.estate.ui.phoneText
import org.openafricamaps.estate.ui.theme.Estate
import org.openafricamaps.estate.ui.theme.Sax
import org.openafricamaps.estate.ui.theme.Type

/** Un numéro, un code. Un nouveau numéro donne en plus un nom. */
@Composable
fun SignInScreen(onDone: () -> Unit, onBack: () -> Unit) {
    val graph = LocalGraph.current
    val scope = rememberCoroutineScope()
    var phone by rememberSaveable { mutableStateOf("") }
    var code by rememberSaveable { mutableStateOf("") }
    var name by rememberSaveable { mutableStateOf("") }
    var kind by rememberSaveable { mutableStateOf("person") }
    var sent by remember { mutableStateOf<CodeSent?>(null) }
    var problem by remember { mutableStateOf<String?>(null) }
    var fields by remember { mutableStateOf<Map<String, String>>(emptyMap()) }
    var busy by remember { mutableStateOf(false) }
    var wait by remember { mutableIntStateOf(0) }
    LaunchedEffect(wait) { if (wait > 0) { delay(1000); wait-- } }

    fun act(ask: suspend () -> Unit) {
        if (busy) return
        busy = true
        scope.launch {
            fields = emptyMap()
            problem = problemOf {
                try {
                    ask()
                } catch (error: Refused) {
                    fields = error.fields
                    throw error
                }
            }
            if (fields.isNotEmpty()) problem = null
            busy = false
        }
    }
    fun askCode() = act {
        sent = graph.api.askCode(phone)
        code = ""
        wait = 60
    }
    fun enter() = act {
        val newcomer = sent!!.newcomer
        graph.signIn(graph.api.signIn(sent!!.phone, code, name.takeIf { newcomer }, kind.takeIf { newcomer }))
        onDone()
    }

    val asked = sent
    Column(Modifier.fillMaxSize().background(Estate.colors.ground).imePadding()) {
        Bar("", { if (asked == null) onBack() else sent = null })
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(20.dp, 8.dp), Arrangement.spacedBy(18.dp)) {
            if (asked == null) {
                Label("Votre numéro de téléphone", style = Type.screen)
                Soft("Il sert à vous connecter. Il n'apparaît sur vos annonces que si vous le voulez.")
                Field(
                    phone, { phone = it.take(20) }, "Téléphone", Modifier.semantics { contentType = ContentType.PhoneNumber }, fields["phone"], "Au Mali, 8 chiffres suffisent.",
                    keyboard = KeyboardOptions(keyboardType = KeyboardType.Phone, imeAction = ImeAction.Go), actions = KeyboardActions { askCode() },
                )
            } else {
                Label(if (asked.newcomer) "Bienvenue" else "Votre code", style = Type.screen)
                Soft("Un code à 6 chiffres pour le ${phoneText(asked.phone)}.")
                // Sans envoi de SMS, le serveur de démonstration donne le code : on le dit, on ne fait pas semblant.
                asked.screenCode?.let { Banner("Démonstration : aucun SMS n'est envoyé. Votre code est $it.", Tone.OLIVE, action = "Remplir le code", onAction = { code = it }) }
                Field(
                    code, { code = it.filter(Char::isDigit).take(6) }, "Code", Modifier.semantics { contentType = ContentType.SmsOtpCode }, fields["code"],
                    keyboard = KeyboardOptions(keyboardType = KeyboardType.NumberPassword, imeAction = if (asked.newcomer) ImeAction.Next else ImeAction.Go), actions = KeyboardActions(onGo = { enter() }),
                )
                if (asked.newcomer) {
                    Field(name, { name = it.take(60) }, if (kind == "agency") "Nom de l'agence" else "Votre nom", error = fields["name"], keyboard = KeyboardOptions(KeyboardCapitalization.Words))
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Choice("Je suis un particulier", kind == "person", { kind = "person" }, Modifier.fillMaxWidth(), Sax.User, true)
                        Choice("Je suis une agence", kind == "agency", { kind = "agency" }, Modifier.fillMaxWidth(), Sax.Briefcase, true)
                    }
                }
                Button(if (wait > 0) "Nouveau code dans $wait s" else "Demander un nouveau code", ::askCode, act = Act.BARE, enabled = wait == 0)
            }
            problem?.let { Banner(it, Tone.STOP, icon = Sax.Warning2) }
        }
        val ready = if (asked == null) phone.count(Char::isDigit) >= 8 else code.length == 6 && (!asked.newcomer || name.trim().length >= 2)
        Button(if (asked == null) "Recevoir un code" else "Entrer", { if (asked == null) askCode() else enter() }, Modifier.fillMaxWidth().navigationBarsPadding().padding(20.dp, 12.dp), busy = busy, enabled = ready)
    }
}
