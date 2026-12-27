package org.openafricamaps.estate.ui.listing

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.rememberTransformableState
import androidx.compose.foundation.gestures.transformable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.core.net.toUri
import kotlinx.coroutines.launch
import org.openafricamaps.estate.LocalGraph
import org.openafricamaps.estate.data.Around
import org.openafricamaps.estate.data.Listing
import org.openafricamaps.estate.data.OwnPlace
import org.openafricamaps.estate.data.Photo
import org.openafricamaps.estate.data.PhoneNumber
import org.openafricamaps.estate.data.Refused
import org.openafricamaps.estate.data.Trip
import org.openafricamaps.estate.maps.EstateMap
import org.openafricamaps.estate.maps.MapHandle
import org.openafricamaps.estate.maps.Mark
import org.openafricamaps.estate.maps.circle
import org.openafricamaps.estate.problemOf
import org.openafricamaps.estate.ui.FEATURES
import org.openafricamaps.estate.ui.PAPERS
import org.openafricamaps.estate.ui.digits
import org.openafricamaps.estate.ui.francs
import org.openafricamaps.estate.ui.icon
import org.openafricamaps.estate.ui.kind
import org.openafricamaps.estate.ui.meters
import org.openafricamaps.estate.ui.moveInParts
import org.openafricamaps.estate.ui.name
import org.openafricamaps.estate.ui.parts.Act
import org.openafricamaps.estate.ui.parts.BackButton
import org.openafricamaps.estate.ui.parts.Banner
import org.openafricamaps.estate.ui.parts.Bar
import org.openafricamaps.estate.ui.parts.Bone
import org.openafricamaps.estate.ui.parts.Button
import org.openafricamaps.estate.ui.parts.Choice
import org.openafricamaps.estate.ui.parts.Heart
import org.openafricamaps.estate.ui.parts.IconAct
import org.openafricamaps.estate.ui.parts.Label
import org.openafricamaps.estate.ui.parts.Notice
import org.openafricamaps.estate.ui.parts.Plate
import org.openafricamaps.estate.ui.parts.Rule
import org.openafricamaps.estate.ui.parts.Section
import org.openafricamaps.estate.ui.parts.Sheet
import org.openafricamaps.estate.ui.parts.Shot
import org.openafricamaps.estate.ui.parts.Soft
import org.openafricamaps.estate.ui.parts.Tag
import org.openafricamaps.estate.ui.parts.Tone
import org.openafricamaps.estate.ui.parts.fell
import org.openafricamaps.estate.ui.plural
import org.openafricamaps.estate.ui.priceText
import org.openafricamaps.estate.ui.since
import org.openafricamaps.estate.ui.theme.Estate
import org.openafricamaps.estate.ui.theme.PlateShape
import org.openafricamaps.estate.ui.theme.Sax
import org.openafricamaps.estate.ui.theme.SaxIcon
import org.openafricamaps.estate.ui.theme.SurfaceShape
import org.openafricamaps.estate.ui.theme.Type

/** La fiche d'un bien. */
@Composable
fun ListingScreen(id: String, onBack: () -> Unit, onSignIn: () -> Unit, onThread: (String) -> Unit, onPlaces: () -> Unit, onEdit: (String) -> Unit, onProblem: (String) -> Unit) {
    val graph = LocalGraph.current
    var listing by remember(id) { mutableStateOf<Listing?>(null) }
    var problem by remember(id) { mutableStateOf<String?>(null) }
    var gone by remember(id) { mutableStateOf(false) }
    var attempt by remember { mutableIntStateOf(0) }
    LaunchedEffect(id, attempt, graph.session.me?.id) {
        problem = problemOf {
            try {
                listing = graph.api.listing(id)
            } catch (error: Refused) {
                gone = error.status == 404
                throw error
            }
        }
    }
    val found = listing
    when {
        found != null -> Details(found, onBack, onSignIn, onThread, onPlaces, onEdit, onProblem)
        problem != null -> Column(Modifier.fillMaxSize().background(Estate.colors.ground)) {
            Bar("Annonce", onBack)
            if (gone) Notice(Sax.House2, "Cette annonce n'est plus là", "Le bien est peut-être déjà pris.", action = "Revenir", onAction = onBack) else {
                Notice(Sax.Wifi, "La fiche n'arrive pas", problem!!, action = "Réessayer", onAction = { problem = null; attempt++ })
            }
        }
        else -> Column(Modifier.fillMaxSize().background(Estate.colors.ground), Arrangement.spacedBy(16.dp)) {
            Box {
                Bone(Modifier.fillMaxWidth().aspectRatio(4 / 3f), RectangleShape)
                BackButton(onBack, Modifier.windowInsetsPadding(WindowInsets.statusBars).padding(8.dp), Estate.colors.surface)
            }
            Bone(Modifier.padding(horizontal = 20.dp).fillMaxWidth(0.5f).height(40.dp))
            Bone(Modifier.padding(horizontal = 20.dp).fillMaxWidth(0.85f).height(28.dp))
            Bone(Modifier.padding(horizontal = 20.dp).fillMaxWidth().height(120.dp))
        }
    }
}

@Composable
private fun Details(listing: Listing, onBack: () -> Unit, onSignIn: () -> Unit, onThread: (String) -> Unit, onPlaces: () -> Unit, onEdit: (String) -> Unit, onProblem: (String) -> Unit) {
    val context = LocalContext.current
    val card = listing.card
    var gallery by rememberSaveable { mutableIntStateOf(-1) }
    var writing by rememberSaveable { mutableStateOf(false) }
    var reporting by rememberSaveable { mutableStateOf(false) }

    Column(Modifier.fillMaxSize().background(Estate.colors.ground)) {
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState())) {
            Box {
                Photos(listing.photos, card.title, kind(card.kind).icon, Modifier.aspectRatio(4 / 3f)) { gallery = it }
                Row(Modifier.fillMaxWidth().windowInsetsPadding(WindowInsets.statusBars).padding(8.dp), Arrangement.spacedBy(8.dp)) {
                    BackButton(onBack, back = Estate.colors.surface)
                    Box(Modifier.weight(1f))
                    IconAct(Sax.Export1, "Partager", { context.share(listing, onProblem) }, back = Estate.colors.surface)
                    if (listing.mine == null) Heart(card, onProblem)
                }
            }
            Column(Modifier.padding(20.dp, 18.dp, 20.dp, 32.dp), Arrangement.spacedBy(28.dp)) {
                Head(listing)
                if (listing.mine == null) MoveIn(listing)
                Facts(listing)
                if (listing.description.isNotBlank()) Section("Le bien") { Label(listing.description) }
                Place(listing, onPlaces)
                Neighbourhood(card.id)
                Publisher(listing)
                if (listing.mine == null) {
                    Banner("Ne payez rien avant d'avoir visité le bien et vu ses papiers, même pour « réserver ».", Tone.BANCO, icon = Sax.ShieldTick)
                    Button("Signaler cette annonce", { reporting = true }, act = Act.BARE, icon = Sax.Flag)
                }
            }
        }
        if (listing.mine != null) {
            Rule()
            Button("Gérer mon annonce", { onEdit(card.id) }, Modifier.fillMaxWidth().windowInsetsPadding(WindowInsets.navigationBars).padding(16.dp, 10.dp), icon = Sax.Edit2)
        } else {
            Contact(listing, onSignIn, { writing = true }, onProblem)
        }
    }
    if (gallery >= 0) Gallery(listing.photos, gallery) { gallery = -1 }
    if (writing) WriteSheet(listing, onSignIn, { writing = false }, onThread)
    if (reporting) ReportSheet(listing, onSignIn) { reporting = false }
}

@Composable
private fun Head(listing: Listing) {
    val card = listing.card
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp), itemVerticalAlignment = Alignment.CenterVertically) {
            Plate(card.priceText, big = true)
            Plate("n° ${card.number}")
            if (card.demo) Tag("Démo")
        }
        if (card.fell) Label("Le prix a baissé : il était de ${francs(card.previousPrice!!)}.", style = Type.smallStrong, color = Estate.colors.banco)
        Column {
            Label(card.title, style = Type.screen)
            Soft(listOfNotNull(kind(card.kind).name, card.locality, card.area).distinct().joinToString(", "))
        }
        listing.market?.let { Market(listing, it.median, it.count, it.perSquareMeter) }
        card.publishedAt?.let { Soft("En ligne depuis ${since(it)}", style = Type.small) }
    }
}

/** Le prix, comparé aux biens semblables du site. Rien si on en connaît moins de cinq. */
@Composable
private fun Market(listing: Listing, median: Long, count: Int, perSquareMeter: Boolean) {
    val card = listing.card
    val price = card.price ?: return
    val own = if (perSquareMeter) price / (card.surface ?: return) else price
    val gap = ((own - median) * 100 / median).toInt()
    val unit = if (perSquareMeter) " le m²" else ""
    val word = when {
        gap <= -10 -> "${-gap} % sous le prix médian"
        gap >= 10 -> "$gap % au-dessus du prix médian"
        else -> "Proche du prix médian"
    }
    Soft("$word de $count biens semblables (${francs(median)}$unit).", style = Type.small)
}

/** Tout ce qu'il faut réunir pour entrer. C'est la question que le loyer cache. */
@Composable
private fun MoveIn(listing: Listing) {
    val total = listing.moveIn ?: return
    Section("Pour entrer, il faut") {
        Sheet {
            for ((name, amount) in listing.moveInParts()) {
                Row(Modifier.fillMaxWidth().padding(vertical = 5.dp), Arrangement.spacedBy(12.dp)) {
                    Soft(name, Modifier.weight(1f))
                    Label(francs(amount))
                }
            }
            Rule(Modifier.padding(vertical = 8.dp))
            Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
                Label("En tout", Modifier.weight(1f), Type.strong)
                Label(francs(total), style = Type.title)
            }
        }
    }
}

@Composable
private fun Facts(listing: Listing) {
    val card = listing.card
    val facts = listOfNotNull(
        card.surface?.let { "Surface" to "${digits(it.toLong())} m²" },
        card.rooms?.let { "Pièces" to "$it" },
        card.bedrooms?.let { "Chambres" to "$it" },
        listing.bathrooms?.let { "Salles d'eau" to "$it" },
        listing.floor?.let { "Étage" to if (it == 0) "Rez-de-chaussée" else "$it" },
        if (card.furnished) "Meublé" to "Oui" else null,
        listing.papers?.let { "Papiers" to PAPERS.getValue(it) },
    )
    if (facts.isEmpty() && listing.features.isEmpty()) return
    Section("En bref") {
        Column {
            for ((name, value) in facts) {
                Row(Modifier.fillMaxWidth().padding(vertical = 7.dp), Arrangement.spacedBy(12.dp)) {
                    Soft(name, Modifier.weight(1f))
                    Label(value, style = Type.strong)
                }
                Rule()
            }
        }
        if (card.deal == "sale" && listing.papers != "title_deed") {
            Soft(if (listing.papers == "none") "Sans papier, la vente n'est pas protégée. Faites-vous accompagner par un notaire." else "Ce papier n'est pas un titre foncier. Vérifiez-le au bureau des domaines avant de payer.", style = Type.small)
        }
        if (listing.features.isNotEmpty()) FlowRow(Modifier.padding(top = 6.dp), Arrangement.spacedBy(18.dp), Arrangement.spacedBy(12.dp)) {
            for (feature in FEATURES.filter { it.key in listing.features }) Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                SaxIcon(feature.icon, null, size = 20.dp, tint = Estate.colors.olive)
                Label(feature.name)
            }
        }
    }
}

// ── L'endroit ───────────────────────────────────────────────────────────────

@Composable
private fun Place(listing: Listing, onPlaces: () -> Unit) {
    val graph = LocalGraph.current
    val scope = rememberCoroutineScope()
    val card = listing.card
    val point = card.point ?: return
    val handle = remember { MapHandle() }
    val places = remember { graph.places.read() }
    var from by remember { mutableStateOf<OwnPlace?>(null) }
    var trip by remember { mutableStateOf<Trip?>(null) }
    var mode by rememberSaveable { mutableStateOf("motorcycle") }
    var problem by remember { mutableStateOf<String?>(null) }
    fun ask(place: OwnPlace, by: String) {
        from = place
        mode = by
        trip = null
        problem = null
        scope.launch {
            problem = problemOf {
                val found = graph.api.trip(card.id, place.point, by)
                // Un autre lieu a pu être choisi pendant l'attente.
                if (from == place && mode == by) {
                    trip = found
                    handle.show(found.line)
                }
            }
        }
    }
    Section("L'endroit", detail = listOf(listing.landmark, listing.hint).filter { it.isNotBlank() }.joinToString(". ").ifEmpty { null }) {
        EstateMap(
            graph.oam, handle,
            Modifier.fillMaxWidth().height(230.dp).clip(SurfaceShape).border(1.dp, Estate.colors.line, SurfaceShape).semantics { contentDescription = "Carte du bien, ${card.locality ?: "position indiquée"}" },
            point, if (card.exact) 15.0 else 14.0,
            marks = (if (card.exact) listOf(Mark("home", point, strong = true)) else emptyList()) + listOfNotNull(from?.let { Mark("from", it.point, it.name) }),
            shapes = if (card.exact) emptyList() else listOf(circle(point)),
            line = trip?.line.orEmpty(),
        )
        Soft(if (card.exact) "Position exacte." else "Le bien est dans ce cercle. La personne qui publie donne l'adresse pour la visite.", style = Type.small)
        Label("Mon trajet", Modifier.padding(top = 6.dp), Type.strong)
        if (places.isEmpty()) {
            Soft("Enregistrez votre travail ou l'école : chaque fiche dira le temps de trajet.", style = Type.small)
            Button("Ajouter mes lieux", onPlaces, act = Act.LINE, icon = Sax.Add)
        } else {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                for (place in places) Choice(place.name, from == place, { ask(place, mode) }, single = true)
            }
            from?.let { place ->
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Choice("À moto", mode == "motorcycle", { ask(place, "motorcycle") }, single = true)
                    Choice("En voiture", mode == "driving", { ask(place, "driving") }, single = true)
                }
                val found = trip
                when {
                    problem != null -> Banner(problem!!, Tone.BANCO, action = "Réessayer", onAction = { ask(place, mode) })
                    found == null -> Bone(Modifier.fillMaxWidth().height(28.dp))
                    else -> Label("${found.minutes} min depuis ${place.name}, ${meters(found.meters)} par la route", style = Type.strong)
                }
                Soft("Durée calculée sans les embouteillages.", style = Type.small)
            }
        }
    }
}

/** Écoles, marchés, soins : arrive après la fiche, et s'efface si la carte ne répond pas. */
@Composable
private fun Neighbourhood(id: String) {
    val graph = LocalGraph.current
    var around by remember(id) { mutableStateOf<List<Around>?>(null) }
    var failed by remember(id) { mutableStateOf(false) }
    LaunchedEffect(id) { failed = problemOf { around = graph.api.around(id) } != null }
    val found = around
    if (failed || found?.isEmpty() == true) return
    Section("À moins d'un kilomètre", detail = "Ce que la carte connaît. Il peut manquer des lieux.") {
        if (found == null) repeat(3) { Bone(Modifier.fillMaxWidth().height(40.dp)) } else Column {
            for (place in found) {
                Row(Modifier.fillMaxWidth().padding(vertical = 9.dp), Arrangement.spacedBy(12.dp)) {
                    SaxIcon(place.icon, null, size = 22.dp, tint = Estate.colors.olive)
                    Column(Modifier.weight(1f)) {
                        Label(place.name, style = Type.strong)
                        place.nearest?.takeIf { !it.equals(place.name, true) }?.let { Soft(it, style = Type.small) }
                    }
                    place.meters?.let { Label("à ${meters(it)}", style = Type.small) }
                }
                Rule()
            }
        }
    }
}

@Composable
private fun Publisher(listing: Listing) {
    val owner = listing.owner
    Section("Qui publie") {
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.clip(PlateShape).background(Estate.colors.sunk).padding(12.dp)) { SaxIcon(if (owner.kind == "agency") Sax.Briefcase else Sax.User, null, tint = Estate.colors.olive) }
            Column(Modifier.weight(1f)) {
                Label(owner.name, style = Type.strong)
                Soft("${if (owner.kind == "agency") "Agence" else "Particulier"}, inscrit depuis ${since(owner.since)}, ${plural(owner.listings, "bien")} en ligne", style = Type.small)
            }
        }
    }
}

// ── Les photos ──────────────────────────────────────────────────────────────

@Composable
private fun Photos(photos: List<Photo>, title: String, icon: Sax, modifier: Modifier, onOpen: (Int) -> Unit) {
    if (photos.isEmpty()) {
        Shot(null, null, modifier.fillMaxWidth(), icon)
        return
    }
    val pages = rememberPagerState { photos.size }
    Box(modifier.fillMaxWidth()) {
        HorizontalPager(pages, Modifier.fillMaxSize()) { page ->
            Shot(photos[page].url, "Photo ${page + 1} sur ${photos.size} : $title", Modifier.fillMaxSize().clickable(onClickLabel = "Agrandir", role = Role.Button) { onOpen(page) }, icon)
        }
        Label("${pages.currentPage + 1} / ${photos.size}", Modifier.align(Alignment.BottomEnd).padding(12.dp).clip(PlateShape).background(Estate.colors.surface).padding(horizontal = 9.dp, vertical = 3.dp), Type.smallStrong)
    }
}

/** Les photos en grand, à pincer pour voir de près. */
@Composable
private fun Gallery(photos: List<Photo>, start: Int, onClose: () -> Unit) {
    val pages = rememberPagerState(start) { photos.size }
    BackHandler(onBack = onClose)
    Box(Modifier.fillMaxSize().background(Estate.colors.ground)) {
        var zoom by remember { mutableFloatStateOf(1f) }
        var shift by remember { mutableStateOf(Offset.Zero) }
        LaunchedEffect(pages.currentPage) { zoom = 1f; shift = Offset.Zero }
        val pinch = rememberTransformableState { _, change, move, _ ->
            zoom = (zoom * change).coerceIn(1f, 4f)
            shift = if (zoom == 1f) Offset.Zero else shift + move
        }
        HorizontalPager(pages, Modifier.fillMaxSize(), userScrollEnabled = zoom == 1f) { page ->
            val here = page == pages.currentPage
            Shot(
                photos[page].url, "Photo ${page + 1} sur ${photos.size}",
                Modifier.fillMaxSize().transformable(pinch, canPan = { zoom > 1f })
                    .pointerInput(Unit) { detectTapGestures(onDoubleTap = { zoom = if (zoom > 1f) 1f else 2.5f; shift = Offset.Zero }) }
                    .graphicsLayer { if (here) { scaleX = zoom; scaleY = zoom; translationX = shift.x; translationY = shift.y } },
                whole = true,
            )
        }
        Row(Modifier.fillMaxWidth().windowInsetsPadding(WindowInsets.statusBars).padding(8.dp), verticalAlignment = Alignment.CenterVertically) {
            BackButton(onClose, back = Estate.colors.surface)
            Box(Modifier.weight(1f))
            Label("${pages.currentPage + 1} / ${photos.size}", Modifier.clip(PlateShape).background(Estate.colors.surface).padding(horizontal = 10.dp, vertical = 5.dp), Type.smallStrong)
        }
    }
}

// ── Joindre ─────────────────────────────────────────────────────────────────

@Composable
private fun Contact(listing: Listing, onSignIn: () -> Unit, onWrite: () -> Unit, onProblem: (String) -> Unit) {
    val graph = LocalGraph.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var busy by remember { mutableStateOf(false) }
    var phone by remember { mutableStateOf<PhoneNumber?>(null) }
    val signedIn = graph.session.me != null
    Column(Modifier.background(Estate.colors.ground)) {
        Rule()
        phone?.takeIf { it.whatsapp }?.let { found ->
            Button("Écrire sur WhatsApp", { context.open("https://wa.me/${found.number.removePrefix("+")}?text=${Uri.encode("Bonjour, votre annonce n° ${listing.card.number} sur OAM-Estate m'intéresse.")}", onProblem) }, Modifier.fillMaxWidth().padding(16.dp, 10.dp, 16.dp, 0.dp), Act.LINE)
        }
        Row(Modifier.fillMaxWidth().windowInsetsPadding(WindowInsets.navigationBars).padding(16.dp, 10.dp), Arrangement.spacedBy(10.dp)) {
            if (listing.hasPhone) Button(
                "Appeler", {
                    if (!signedIn) onSignIn() else scope.launch {
                        busy = true
                        problemOf {
                            val found = phone ?: graph.api.phone(listing.card.id)
                            phone = found
                            // Le clavier du téléphone s'ouvre avec le numéro : la personne décide d'appeler.
                            context.open("tel:${found.number}", onProblem, Intent.ACTION_DIAL)
                        }?.let(onProblem)
                        busy = false
                    }
                },
                Modifier.weight(1f), Act.LINE, Sax.Call, busy,
            )
            Button("Écrire", { if (signedIn) onWrite() else onSignIn() }, Modifier.weight(1f), icon = Sax.Message)
        }
    }
}

private fun Context.open(address: String, onProblem: (String) -> Unit, action: String = Intent.ACTION_VIEW) = try {
    startActivity(Intent(action, address.toUri()))
} catch (_: ActivityNotFoundException) {
    onProblem("Aucune application ne peut faire cela sur ce téléphone.")
}

/** Partage un texte : l'application n'a pas de site public, seulement un numéro de plaque à chercher. */
private fun Context.share(listing: Listing, onProblem: (String) -> Unit) = try {
    val card = listing.card
    val text = "${card.title}, ${card.priceText}${card.locality?.let { ", $it" }.orEmpty()}. Annonce n° ${card.number} dans OAM-Estate."
    startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text), null))
} catch (_: ActivityNotFoundException) {
    onProblem("Aucune application ne peut partager sur ce téléphone.")
}
