package org.openafricamaps.estate.ui.publish

import android.net.Uri
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import androidx.core.net.toUri
import androidx.core.content.FileProvider
import java.io.File
import org.openafricamaps.estate.LocalGraph
import org.openafricamaps.estate.maps.BAMAKO
import org.openafricamaps.estate.maps.EstateMap
import org.openafricamaps.estate.maps.Found
import org.openafricamaps.estate.maps.MapHandle
import org.openafricamaps.estate.maps.PlaceField
import org.openafricamaps.estate.maps.rememberWhereAmI
import org.openafricamaps.estate.ui.KINDS
import org.openafricamaps.estate.ui.PAPERS
import org.openafricamaps.estate.ui.explore.Deals
import org.openafricamaps.estate.ui.featuresOf
import org.openafricamaps.estate.ui.francs
import org.openafricamaps.estate.ui.kind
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
import org.openafricamaps.estate.ui.parts.ListingCard
import org.openafricamaps.estate.ui.parts.Notice
import org.openafricamaps.estate.ui.parts.NumberField
import org.openafricamaps.estate.ui.parts.Rule
import org.openafricamaps.estate.ui.parts.Section
import org.openafricamaps.estate.ui.parts.Sheet
import org.openafricamaps.estate.ui.parts.Shot
import org.openafricamaps.estate.ui.parts.Soft
import org.openafricamaps.estate.ui.parts.Switch
import org.openafricamaps.estate.ui.parts.Tag
import org.openafricamaps.estate.ui.parts.Tone
import org.openafricamaps.estate.ui.plural
import org.openafricamaps.estate.ui.theme.ControlShape
import org.openafricamaps.estate.ui.theme.Estate
import org.openafricamaps.estate.ui.theme.Sax
import org.openafricamaps.estate.ui.theme.SaxIcon
import org.openafricamaps.estate.ui.theme.SurfaceShape
import org.openafricamaps.estate.ui.theme.Type

const val MAX_PHOTOS = 12

/** Publier, une question par écran. */
@Composable
fun EditorScreen(model: EditorModel, onBack: () -> Unit, onDone: (sent: Boolean) -> Unit) {
    val back = { if (model.step == Step.KIND) onBack() else model.go(Step.entries[model.step.ordinal - 1]) }
    BackHandler(model.step != Step.KIND, back)
    Column(Modifier.fillMaxSize().background(Estate.colors.ground).imePadding()) {
        Bar(if (model.isNew) "Publier un bien" else "Annonce n° ${model.listing?.card?.number ?: ""}", back) {
            if (model.listing != null) Button("Finir plus tard", onBack, act = Act.BARE)
        }
        if (model.loading) {
            Column(Modifier.padding(20.dp), Arrangement.spacedBy(14.dp)) { repeat(4) { Bone(Modifier.fillMaxWidth().height(64.dp)) } }
            return@Column
        }
        if (!model.isNew && model.listing == null) {
            Notice(Sax.Wifi, "L'annonce n'arrive pas", model.problem.orEmpty(), action = "Revenir", onAction = onBack)
            return@Column
        }
        Progress(model.step)
        AnimatedContent(
            model.step, Modifier.weight(1f), label = "étape",
            transitionSpec = {
                val side = if (targetState > initialState) 1 else -1
                (slideInHorizontally { it / 6 * side } + fadeIn()) togetherWith (slideOutHorizontally { -it / 6 * side } + fadeOut())
            },
        ) { step ->
            if (step == Step.PLACE) PlaceStep(model) else Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp, 14.dp, 20.dp, 24.dp), Arrangement.spacedBy(22.dp)) {
                Label(step.title, style = Type.screen)
                when (step) {
                    Step.KIND -> KindStep(model)
                    Step.DETAILS -> DetailsStep(model)
                    Step.PRICE -> PriceStep(model)
                    Step.PHOTOS -> PhotosStep(model)
                    Step.WORDS -> WordsStep(model)
                    else -> ReviewStep(model)
                }
            }
        }
        model.problem?.let { Banner(it, Tone.STOP, Modifier.padding(horizontal = 20.dp, vertical = 6.dp), Sax.Warning2) }
        Rule()
        val missing = model.listing?.mine?.missing.orEmpty()
        val last = model.step == Step.REVIEW
        val waits = last && model.listing?.card?.status == "pending"
        Button(
            when {
                !last -> "Continuer"
                model.online || waits -> "Terminer"
                else -> "Envoyer en relecture"
            },
            { if (!last) model.next() else if (model.online || waits) model.next { onDone(false) } else model.submit { onDone(true) } },
            Modifier.fillMaxWidth().navigationBarsPadding().padding(20.dp, 10.dp), busy = model.busy,
            enabled = model.sending == 0 && (!last || missing.isEmpty()) && (model.step != Step.PLACE || model.draft.spot != null),
        )
    }
}

@Composable
private fun Progress(step: Step) {
    val colors = Estate.colors
    val done by animateFloatAsState((step.ordinal + 1f) / Step.entries.size, label = "avancée")
    Box(Modifier.fillMaxWidth().padding(horizontal = 20.dp).height(4.dp).clip(ControlShape).background(colors.sunk).semantics { contentDescription = "Étape ${step.ordinal + 1} sur ${Step.entries.size}" }) {
        Box(Modifier.fillMaxWidth(done).fillMaxHeight().clip(ControlShape).background(colors.olive))
    }
}

@Composable
private fun ColumnScope.KindStep(model: EditorModel) {
    Deals(model.draft.deal, names = "À louer" to "À vendre", onDeal = model::chooseDeal)
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        for (kind in KINDS) Choice(kind.name, model.draft.kind == kind.key, { model.chooseKind(kind.key) }, Modifier.fillMaxWidth(), kind.icon, true)
    }
    Soft("Publier est gratuit. Une personne relit chaque annonce avant qu'elle paraisse.")
}

/** La carte bouge sous une épingle fixe : plus sûr qu'un doigt qui cache l'endroit. */
@Composable
private fun PlaceStep(model: EditorModel) {
    val graph = LocalGraph.current
    val colors = Estate.colors
    val handle = remember { MapHandle() }
    val start = remember { model.draft.spot }
    var touched by remember { mutableStateOf(start != null) }
    var problem by remember { mutableStateOf<String?>(null) }
    val whereAmI = rememberWhereAmI { found ->
        problem = when (found) {
            is Found.Here -> { touched = true; handle.moveTo(found.point, 17.0); null }
            Found.Refused -> "Sans la permission de position, cherchez un lieu proche puis déplacez la carte."
            Found.Unknown -> "Position introuvable. Cherchez un lieu proche puis déplacez la carte."
        }
    }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
        Column(Modifier.padding(20.dp, 14.dp, 20.dp, 12.dp), Arrangement.spacedBy(10.dp)) {
            Label(Step.PLACE.title, style = Type.screen)
            PlaceField(graph.oam, "Un lieu tout près", { touched = true; handle.moveTo(it.point, 16.5) })
        }
        Box(Modifier.fillMaxWidth().height(300.dp)) {
            EstateMap(
                graph.oam, handle, Modifier.fillMaxSize().semantics { contentDescription = "Carte. Déplacez-la pour mettre l'épingle sur le bien." },
                start ?: BAMAKO, if (start == null) 12.0 else 17.0,
                onMoved = { touched = true },
                onRest = { if (touched) handle.center()?.let(model::chooseSpot) },
            )
            // La pointe de l'épingle est au centre de la carte.
            SaxIcon(Sax.Location, null, Modifier.align(Alignment.Center).padding(bottom = 44.dp), 46.dp, true, colors.banco)
            IconAct(Sax.Gps, "Ma position", whereAmI, Modifier.align(Alignment.BottomEnd).padding(16.dp), back = colors.surface, line = true)
        }
        Column(Modifier.padding(20.dp, 14.dp, 20.dp, 24.dp), Arrangement.spacedBy(14.dp)) {
            problem?.let { Banner(it, Tone.BANCO) }
            val found = model.described
            Label(
                when {
                    model.draft.spot == null -> "Déplacez la carte jusqu'à l'entrée du bien."
                    found != null -> found.address
                    else -> "Épingle posée."
                }, style = Type.strong,
            )
            model.fields["spot"]?.let { Label(it, style = Type.small, color = colors.stop) }
            Switch("Montrer l'endroit exact", model.draft.exact, { model.draft = model.draft.copy(exact = it) }, detail = if (model.draft.exact) "Tout le monde verra le point." else "Les gens verront un cercle, pas votre porte.")
            Field(model.draft.hint, { model.draft = model.draft.copy(hint = it.take(200)) }, "Un repère, si vous voulez", hint = "Par exemple : derrière la mosquée, portail bleu.", error = model.fields["hint"], keyboard = KeyboardOptions(KeyboardCapitalization.Sentences))
        }
    }
}

@Composable
private fun ColumnScope.DetailsStep(model: EditorModel) {
    val draft = model.draft
    val fields = model.fields
    val land = draft.kind == "land"
    NumberField(draft.surface?.toLong(), { model.draft = draft.copy(surface = it?.toInt()) }, if (land) "Surface du terrain" else "Surface, si vous la connaissez", unit = "m²", error = fields["surface"], most = 8)
    if (!land) Column {
        val lived = draft.kind in setOf("apartment", "house")
        Counter("Pièces", draft.rooms, { model.draft = draft.copy(rooms = it) }, least = 1, most = 60, error = fields["rooms"])
        if (lived) {
            Rule()
            Counter("Chambres", draft.bedrooms, { model.draft = draft.copy(bedrooms = it) }, error = fields["bedrooms"])
        }
        Rule()
        Counter("Salles d'eau", draft.bathrooms, { model.draft = draft.copy(bathrooms = it) }, error = fields["bathrooms"])
        Rule()
        Counter("Étage", draft.floor, { model.draft = draft.copy(floor = it) }, most = 60, error = fields["floor"]) { if (it == 0) "Rez-de-ch." else "$it" }
        if (draft.deal == "rent" && lived) {
            Rule()
            Switch("Meublé", draft.furnished, { model.draft = draft.copy(furnished = it) })
        }
    }
    if (draft.deal == "sale") Section("Les papiers", detail = "Dites la vérité : les acheteurs demanderont à les voir.") {
        for ((key, name) in PAPERS) Choice(name, draft.papers == key, { model.draft = draft.copy(papers = key) }, Modifier.fillMaxWidth(), single = true)
        fields["papers"]?.let { Label(it, style = Type.small, color = Estate.colors.stop) }
    }
    Section(if (land) "Ce qui arrive au terrain" else "L'équipement") {
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            for (feature in featuresOf(draft.kind)) {
                val on = feature.key in draft.features
                Choice(feature.name, on, { model.draft = draft.copy(features = if (on) draft.features - feature.key else draft.features + feature.key) }, icon = feature.icon)
            }
        }
    }
}

@Composable
private fun ColumnScope.PriceStep(model: EditorModel) {
    val draft = model.draft
    val fields = model.fields
    val rent = draft.deal == "rent"
    NumberField(draft.price, { model.draft = draft.copy(price = it) }, if (rent) "Loyer par mois" else "Prix de vente", unit = "F CFA", error = fields["price"], most = 12)
    if (rent) {
        Section("À verser à l'entrée", detail = "Une annonce claire évite les visites pour rien.") {
            Column {
                Counter("Avance", draft.advanceMonths, { model.draft = draft.copy(advanceMonths = it) }, most = 24, error = fields["advanceMonths"]) { "$it mois" }
                Rule()
                Counter("Caution", draft.depositMonths, { model.draft = draft.copy(depositMonths = it) }, most = 24, error = fields["depositMonths"]) { "$it mois" }
                Rule()
                Counter("Frais d'agence", draft.feeMonths, { model.draft = draft.copy(feeMonths = it) }, most = 6, error = fields["feeMonths"]) { "$it mois" }
            }
        }
        val months = listOfNotNull(draft.advanceMonths, draft.depositMonths, draft.feeMonths).sum()
        draft.price?.takeIf { months > 0 }?.let { price ->
            Sheet {
                Soft("Le locataire réunira")
                Label(francs(price * months), style = Type.screen)
            }
        }
    } else draft.surface?.takeIf { draft.kind == "land" && it > 0 }?.let { surface -> draft.price?.let { Soft("Soit ${francs(it / surface)} le m².") } }
    Switch("Montrer mon téléphone", draft.showPhone, { model.draft = draft.copy(showPhone = it) }, detail = if (draft.showPhone) "Seulement aux personnes connectées qui le demandent." else "On ne pourra que vous écrire ici.")
}

@Composable
private fun ColumnScope.PhotosStep(model: EditorModel) {
    val context = LocalContext.current
    val photos = model.listing?.photos.orEmpty()
    val room = MAX_PHOTOS - photos.size - model.sending
    val pick = rememberLauncherForActivityResult(ActivityResultContracts.PickMultipleVisualMedia(MAX_PHOTOS)) { chosen -> if (chosen.isNotEmpty()) model.addPhotos(chosen.take(room)) }
    var shot by rememberSaveable { mutableStateOf<String?>(null) }
    val camera = rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { taken -> shot?.takeIf { taken }?.let { model.addPhotos(listOf(it.toUri())) } }
    Soft("Des photos prises de jour donnent bien plus d'appels. La première sert de couverture.")
    model.fields["photos"]?.let { Label(it, color = Estate.colors.stop) }
    if (room > 0) Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        Button("Choisir", { pick.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) }, Modifier.weight(1f), icon = Sax.GalleryAdd)
        Button("Photographier", {
            val file = File(context.cacheDir, "shots").apply { mkdirs() }.let { File.createTempFile("bien", ".jpg", it) }
            val uri = FileProvider.getUriForFile(context, "${context.packageName}.photos", file)
            shot = uri.toString()
            camera.launch(uri)
        }, Modifier.weight(1f), Act.LINE, Sax.Camera)
    }
    if (model.sending > 0) Banner("Envoi de ${plural(model.sending, "photo")}. Restez sur cet écran.", Tone.OLIVE, icon = Sax.Export1)
    for (photo in photos) {
        val first = photo == photos.first()
        Column(Modifier.fillMaxWidth().clip(SurfaceShape).background(Estate.colors.surface).border(1.dp, Estate.colors.line, SurfaceShape)) {
            Shot(photo.small, "Photo ${photos.indexOf(photo) + 1}", Modifier.fillMaxWidth().aspectRatio(16 / 9f))
            Row(Modifier.fillMaxWidth().padding(start = 12.dp, end = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.weight(1f)) { if (first) Tag("Couverture", tone = Tone.OLIVE) else Button("En faire la couverture", { model.first(photo.id) }, act = Act.BARE, enabled = !model.busy) }
                IconAct(Sax.Trash, "Retirer la photo ${photos.indexOf(photo) + 1}", { model.removePhoto(photo.id) }, tint = Estate.colors.soft)
            }
        }
    }
}

@Composable
private fun ColumnScope.WordsStep(model: EditorModel) {
    val draft = model.draft
    LaunchedEffect(Unit) { if (draft.title.isBlank()) model.draft = draft.copy(title = model.suggestedTitle()) }
    Field(draft.title, { model.draft = draft.copy(title = it.take(90)) }, "Titre", error = model.fields["title"], hint = "${draft.title.length} lettres sur 90", keyboard = KeyboardOptions(KeyboardCapitalization.Sentences))
    Field(
        draft.description, { model.draft = draft.copy(description = it.take(4000)) }, "Description", error = model.fields["description"], lines = 7, keyboard = KeyboardOptions(KeyboardCapitalization.Sentences),
        hint = "La lumière, le voisinage, l'état, l'eau et le courant. N'écrivez pas de numéro de téléphone ici.",
    )
}

@Composable
private fun ColumnScope.ReviewStep(model: EditorModel) {
    val listing = model.listing ?: return
    val mine = listing.mine ?: return
    if (mine.reviewNote.isNotBlank()) Banner("La relecture demande : ${mine.reviewNote}", Tone.BANCO, icon = Sax.Edit2)
    if (mine.missing.isNotEmpty()) Section("Il manque encore") {
        for (field in mine.missing) {
            val step = Step.entries.first { field in it.fields }
            Button("${MISSING[field] ?: field} : ${step.title.lowercase()}", { model.go(step) }, Modifier.fillMaxWidth(), Act.LINE)
        }
    }
    ListingCard(listing.card, {}, heart = false)
    if (listing.moveIn != null) Soft("Pour entrer : ${francs(listing.moveIn)}.")
    Label(listing.description.ifBlank { "${kind(listing.card.kind).name}, sans description." })
    Soft(
        when {
            listing.card.status == "pending" -> "Votre annonce est en relecture. Vous pouvez encore la corriger."
            model.online -> "Changer le prix ne demande pas de relecture. Le reste, si."
            else -> "La relecture prend en général moins d'une journée. Vous verrez la réponse dans Mes annonces."
        },
        style = Type.small,
    )
}

private val MISSING = mapOf(
    "photos" to "Une photo", "spot" to "L'endroit", "price" to "Le prix", "surface" to "La surface", "rooms" to "Les pièces",
    "title" to "Un titre", "description" to "Une description", "depositMonths" to "La caution", "papers" to "Les papiers",
)
