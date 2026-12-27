package org.openafricamaps.estate.ui.talks

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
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
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.LifecycleResumeEffect
import java.util.Calendar
import kotlin.time.Clock
import kotlin.time.Duration.Companion.seconds
import kotlin.time.Instant
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.openafricamaps.estate.LocalGraph
import org.openafricamaps.estate.data.Conversation
import org.openafricamaps.estate.data.Message
import org.openafricamaps.estate.data.Thread
import org.openafricamaps.estate.problemOf
import org.openafricamaps.estate.ui.kind
import org.openafricamaps.estate.ui.listing.BottomSheet
import org.openafricamaps.estate.ui.parts.Act
import org.openafricamaps.estate.ui.parts.Banner
import org.openafricamaps.estate.ui.parts.Bar
import org.openafricamaps.estate.ui.parts.Bone
import org.openafricamaps.estate.ui.parts.Button
import org.openafricamaps.estate.ui.parts.Choice
import org.openafricamaps.estate.ui.parts.Counter
import org.openafricamaps.estate.ui.parts.Field
import org.openafricamaps.estate.ui.parts.IconAct
import org.openafricamaps.estate.ui.parts.Label
import org.openafricamaps.estate.ui.parts.ListingLine
import org.openafricamaps.estate.ui.parts.Notice
import org.openafricamaps.estate.ui.parts.Rule
import org.openafricamaps.estate.ui.parts.Shot
import org.openafricamaps.estate.ui.parts.Soft
import org.openafricamaps.estate.ui.parts.Tone
import org.openafricamaps.estate.ui.theme.ControlShape
import org.openafricamaps.estate.ui.theme.Estate
import org.openafricamaps.estate.ui.theme.Sax
import org.openafricamaps.estate.ui.theme.SaxIcon
import org.openafricamaps.estate.ui.theme.SurfaceShape
import org.openafricamaps.estate.ui.theme.Type
import org.openafricamaps.estate.ui.visitText
import org.openafricamaps.estate.ui.whenText

/** Ce qu'une conversation dit en une ligne. */
fun Message.summary(): String {
    val said = when {
        visitAt == null -> text
        visitAnswer == "accepted" -> "Visite acceptée, ${visitText(visitAt)}"
        visitAnswer == "declined" -> "Visite refusée"
        else -> "Visite demandée, ${visitText(visitAt)}"
    }
    return if (mine) "Vous : $said" else said
}

@Composable
fun MessagesScreen(onThread: (String) -> Unit, onSignIn: () -> Unit, onExplore: () -> Unit) {
    val graph = LocalGraph.current
    val signedIn = graph.session.me != null
    var threads by remember(signedIn) { mutableStateOf<List<Conversation>?>(null) }
    var problem by remember { mutableStateOf<String?>(null) }
    var round by remember { mutableIntStateOf(0) }
    LifecycleResumeEffect(Unit) {
        round++
        onPauseOrDispose {}
    }
    LaunchedEffect(signedIn, round) {
        if (signedIn) while (true) {
            problem = problemOf { threads = graph.api.conversations() }
            graph.countUnread()
            delay(20.seconds)
        }
    }
    Column(Modifier.fillMaxSize().background(Estate.colors.ground)) {
        Bar("Messages")
        val found = threads
        when {
            !signedIn -> Notice(Sax.Messages2, "Vos échanges seront ici", "Connectez-vous pour écrire aux propriétaires et organiser une visite.", action = "Me connecter", onAction = onSignIn)
            found == null && problem != null -> Notice(Sax.Wifi, "Les messages n'arrivent pas", problem!!, action = "Réessayer", onAction = { problem = null; round++ })
            found == null -> Column(Modifier.padding(16.dp), Arrangement.spacedBy(12.dp)) { repeat(4) { Bone(Modifier.fillMaxWidth().height(84.dp)) } }
            found.isEmpty() -> Notice(Sax.Messages2, "Aucun échange", "Écrivez depuis une annonce : la réponse arrivera ici.", action = "Chercher un bien", onAction = onExplore)
            else -> LazyColumn(Modifier.fillMaxSize()) {
                problem?.let { item { Banner(it, Tone.BANCO, Modifier.padding(horizontal = 16.dp, vertical = 6.dp), Sax.Wifi) } }
                items(found, { it.id }) { thread ->
                    ThreadLine(thread) { onThread(thread.id) }
                    Rule(Modifier.padding(start = 92.dp))
                }
            }
        }
    }
}

@Composable
private fun ThreadLine(thread: Conversation, onOpen: () -> Unit) {
    val fresh = thread.unread > 0
    Row(Modifier.fillMaxWidth().clickable(onClick = onOpen).padding(horizontal = 16.dp, vertical = 12.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
        Shot(thread.listing.photo, null, Modifier.size(64.dp).clip(ControlShape), kind(thread.listing.kind).icon)
        Column(Modifier.weight(1f)) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                Label(thread.with, Modifier.weight(1f), Type.strong, lines = 1)
                thread.last?.let { Soft(whenText(it.createdAt), style = Type.small) }
            }
            Soft("n° ${thread.listing.number}, ${thread.listing.title}", style = Type.small, lines = 1)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                Label(thread.last?.summary().orEmpty(), Modifier.weight(1f), if (fresh) Type.smallStrong else Type.small, lines = 1)
                if (fresh) Label("${thread.unread}", Modifier.semantics { contentDescription = "${thread.unread} non lus" }.clip(CircleShape).background(Estate.colors.olive).padding(horizontal = 8.dp, vertical = 2.dp), Type.smallStrong, Estate.colors.oliveInk)
            }
        }
    }
}

// ── Un échange ──────────────────────────────────────────────────────────────

private val QUICK_SEEKER = listOf("Le bien est-il encore disponible ?", "Le prix est-il négociable ?", "Quels papiers avez-vous ?")
private val QUICK_OWNER = listOf("Oui, il est disponible.", "Quand voulez-vous visiter ?", "Désolé, il est déjà pris.")

@Composable
fun ThreadScreen(id: String, onBack: () -> Unit, onListing: (String) -> Unit) {
    val graph = LocalGraph.current
    val scope = rememberCoroutineScope()
    val touch = LocalHapticFeedback.current
    var thread by remember(id) { mutableStateOf<Thread?>(null) }
    var text by rememberSaveable(id) { mutableStateOf("") }
    var problem by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    var planning by rememberSaveable { mutableStateOf(false) }
    var menu by rememberSaveable { mutableStateOf(false) }
    var round by remember { mutableIntStateOf(0) }
    val rows = rememberLazyListState()

    // On relit souvent quand l'écran est ouvert, jamais en arrière-plan.
    LifecycleResumeEffect(id) {
        round++
        val reading = scope.launch {
            while (true) {
                problem = problemOf { thread = graph.api.thread(id) }
                graph.countUnread()
                delay(5.seconds)
            }
        }
        onPauseOrDispose { reading.cancel() }
    }
    LaunchedEffect(thread?.messages?.size) { thread?.messages?.size?.takeIf { it > 0 }?.let { rows.scrollToItem(it - 1) } }
    fun act(after: () -> Unit = {}, ask: suspend () -> Thread) {
        if (busy) return
        busy = true
        scope.launch {
            problem = problemOf {
                thread = ask()
                after()
            }
            busy = false
        }
    }

    Column(Modifier.fillMaxSize().background(Estate.colors.ground).imePadding()) {
        val found = thread
        Bar(found?.conversation?.with ?: "Échange", onBack) { if (found != null) IconAct(Sax.More, "Autres actions", { menu = true }) }
        if (found == null) {
            if (problem != null) Notice(Sax.Wifi, "L'échange n'arrive pas", problem!!) else Column(Modifier.padding(16.dp), Arrangement.spacedBy(12.dp)) {
                Bone(Modifier.fillMaxWidth().height(96.dp))
                Bone(Modifier.fillMaxWidth(0.7f).height(56.dp))
                Bone(Modifier.align(Alignment.End).fillMaxWidth(0.6f).height(56.dp))
            }
            return@Column
        }
        val talk = found.conversation
        Rule()
        ListingLine(talk.listing, onOpen = { onListing(talk.listing.id) })
        Rule()
        LazyColumn(Modifier.weight(1f).fillMaxWidth(), rows, PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            itemsIndexed(found.messages, { _, message -> message.id }) { index, message ->
                val before = found.messages.getOrNull(index - 1)
                Column(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp)) {
                    if (before == null || (message.createdAt - before.createdAt).inWholeHours >= 4) {
                        Soft(whenText(message.createdAt), Modifier.align(Alignment.CenterHorizontally).padding(vertical = 8.dp), Type.small)
                    }
                    Bubble(message, busy, Modifier.align(if (message.mine) Alignment.End else Alignment.Start)) { yes ->
                        touch.performHapticFeedback(HapticFeedbackType.Confirm)
                        act { graph.api.answerVisit(message.id, yes) }
                    }
                }
            }
        }
        problem?.let { Banner(it, Tone.BANCO, Modifier.padding(horizontal = 16.dp, vertical = 4.dp), Sax.Wifi) }
        if (talk.blocked != null) {
            Rule()
            Banner(
                if (talk.blocked == "me") "Vous avez bloqué cette personne. Elle ne peut plus vous écrire." else "Cette personne ne reçoit plus vos messages.", Tone.PLAIN,
                Modifier.navigationBarsPadding().padding(16.dp), Sax.Slash, if (talk.blocked == "me") "Débloquer" else null,
            ) { act { graph.api.block(id, false) } }
        } else {
            Rule()
            Column(Modifier.navigationBarsPadding().padding(vertical = 10.dp), Arrangement.spacedBy(10.dp)) {
                if (text.isEmpty()) Row(Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = 16.dp), Arrangement.spacedBy(8.dp)) {
                    Choice("Proposer une visite", false, { planning = true }, icon = Sax.Calendar1)
                    for (quick in if (talk.owner) QUICK_OWNER else QUICK_SEEKER) Choice(quick, false, { text = quick })
                }
                Row(Modifier.padding(horizontal = 16.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
                    Field(text, { text = it.take(2000) }, "Votre message", Modifier.weight(1f), lines = 1, keyboard = KeyboardOptions(KeyboardCapitalization.Sentences))
                    IconAct(Sax.Send1, "Envoyer", {
                        if (text.isNotBlank()) act({ text = ""; touch.performHapticFeedback(HapticFeedbackType.Confirm) }) { graph.api.reply(id, text.trim()) }
                    }, Modifier.padding(top = 8.dp).size(52.dp), filled = true, tint = Estate.colors.oliveInk, back = Estate.colors.olive)
                }
            }
        }
    }
    if (planning) VisitSheet({ planning = false }) { at -> act({ planning = false }) { graph.api.askVisit(id, at) } }
    val talk = thread?.conversation
    if (menu && talk != null) BottomSheet(talk.with, { menu = false }) {
        Soft("Bloquer met fin à l'échange : aucun de vous deux ne pourra plus écrire à l'autre ici.")
        if (talk.blocked == "me") Button("Débloquer", { menu = false; act { graph.api.block(id, false) } }, Modifier.fillMaxWidth(), Act.LINE) else {
            Button("Bloquer cette personne", { menu = false; act { graph.api.block(id, true) } }, Modifier.fillMaxWidth(), Act.STOP, Sax.Slash)
        }
        Button("Revenir", { menu = false }, Modifier.fillMaxWidth(), Act.LINE)
    }
}

@Composable
private fun Bubble(message: Message, busy: Boolean, modifier: Modifier, onAnswer: (Boolean) -> Unit) {
    val colors = Estate.colors
    val visit = message.visitAt
    if (visit != null) {
        Column(modifier.widthIn(max = 320.dp).clip(SurfaceShape).background(colors.surface).border(1.dp, colors.line, SurfaceShape).padding(14.dp), Arrangement.spacedBy(10.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                SaxIcon(Sax.Calendar1, null, tint = colors.olive, filled = true)
                Column {
                    Label(if (message.mine) "Vous proposez une visite" else "Visite proposée", style = Type.small, color = colors.soft)
                    Label(visitText(visit), style = Type.strong)
                }
            }
            when {
                message.visitAnswer == "accepted" -> Label("Acceptée", style = Type.smallStrong, color = colors.olive)
                message.visitAnswer == "declined" -> Label("Refusée", style = Type.smallStrong, color = colors.stop)
                visit < Clock.System.now() -> Soft("Sans réponse, l'heure est passée.", style = Type.small)
                message.mine -> Soft("En attente de réponse.", style = Type.small)
                else -> Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button("Refuser", { onAnswer(false) }, act = Act.LINE, enabled = !busy)
                    Button("Accepter", { onAnswer(true) }, enabled = !busy)
                }
            }
        }
    } else {
        Box(modifier.widthIn(max = 300.dp).clip(RoundedCornerShape(12.dp, 12.dp, if (message.mine) 3.dp else 12.dp, if (message.mine) 12.dp else 3.dp)).background(if (message.mine) colors.oliveWash else colors.sunk).padding(horizontal = 13.dp, vertical = 9.dp)) {
            Label(message.text)
        }
    }
}

/** Un jour et une heure, sans calendrier à déplier : les visites se font dans la semaine. */
@Composable
private fun VisitSheet(onClose: () -> Unit, onVisit: (Instant) -> Unit) {
    var day by rememberSaveable { mutableIntStateOf(1) }
    var hour by rememberSaveable { mutableIntStateOf(10) }
    fun at(day: Int, hour: Int): Instant = Calendar.getInstance().run {
        add(Calendar.DAY_OF_YEAR, day)
        set(Calendar.HOUR_OF_DAY, hour)
        set(Calendar.MINUTE, 0)
        set(Calendar.SECOND, 0)
        set(Calendar.MILLISECOND, 0)
        Instant.fromEpochMilliseconds(timeInMillis)
    }
    BottomSheet("Proposer une visite", onClose) {
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            for (choice in 0..7) Choice(
                when (choice) {
                    0 -> "Aujourd'hui"
                    1 -> "Demain"
                    else -> visitText(at(choice, 8)).substringBefore(" à").split(' ').let { (name, number) -> "${name.replaceFirstChar(Char::uppercase)} $number" }
                }, day == choice, { day = choice }, single = true,
            )
        }
        Counter("Heure", hour, { hour = it ?: 7 }, least = 7, most = 19) { "$it h" }
        val chosen = at(day, hour)
        val late = chosen < Clock.System.now() + (15 * 60).seconds
        Button(if (late) "Cette heure est passée" else "Proposer ${visitText(chosen)}", { onVisit(chosen) }, Modifier.fillMaxWidth(), enabled = !late)
        Soft("Visitez de jour, et accompagné si vous le pouvez.", style = Type.small)
    }
}
