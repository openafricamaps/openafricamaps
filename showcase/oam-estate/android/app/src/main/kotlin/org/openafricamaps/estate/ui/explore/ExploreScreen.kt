package org.openafricamaps.estate.ui.explore

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.Crossfade
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.filter
import kotlinx.coroutines.launch
import org.openafricamaps.estate.LocalGraph
import org.openafricamaps.estate.data.Point
import org.openafricamaps.estate.data.Search
import org.openafricamaps.estate.maps.BAMAKO
import org.openafricamaps.estate.maps.EstateMap
import org.openafricamaps.estate.maps.Found
import org.openafricamaps.estate.maps.MapHandle
import org.openafricamaps.estate.maps.Mark
import org.openafricamaps.estate.maps.rememberWhereAmI
import org.openafricamaps.estate.maps.shapes
import org.openafricamaps.estate.ui.label
import org.openafricamaps.estate.ui.parts.Act
import org.openafricamaps.estate.ui.parts.Banner
import org.openafricamaps.estate.ui.parts.Button
import org.openafricamaps.estate.ui.parts.CardBone
import org.openafricamaps.estate.ui.parts.Heart
import org.openafricamaps.estate.ui.parts.IconAct
import org.openafricamaps.estate.ui.parts.Label
import org.openafricamaps.estate.ui.parts.ListingCard
import org.openafricamaps.estate.ui.parts.ListingLine
import org.openafricamaps.estate.ui.parts.Notice
import org.openafricamaps.estate.ui.parts.Soft
import org.openafricamaps.estate.ui.parts.Tone
import org.openafricamaps.estate.ui.plural
import org.openafricamaps.estate.ui.theme.ControlShape
import org.openafricamaps.estate.ui.theme.Estate
import org.openafricamaps.estate.ui.theme.Sax
import org.openafricamaps.estate.ui.theme.SaxIcon
import org.openafricamaps.estate.ui.theme.SurfaceShape
import org.openafricamaps.estate.ui.theme.Type

/** Chercher : la carte d'abord, la liste d'un geste. */
@Composable
fun ExploreScreen(model: ExploreModel, drawing: Boolean, onDrawing: (Boolean) -> Unit, onWhere: () -> Unit, onListing: (String) -> Unit, onProblem: (String) -> Unit) {
    val graph = LocalGraph.current
    val asList = graph.settings.list
    var filters by rememberSaveable { mutableStateOf(false) }
    val rows = rememberLazyListState()
    val handle = remember { MapHandle() }

    Column(Modifier.fillMaxSize().background(Estate.colors.ground)) {
        if (drawing) DrawingBar { onDrawing(false) } else {
            SearchBar(model, onWhere, { filters = true })
        }
        Box(Modifier.weight(1f).fillMaxWidth()) {
            Crossfade(asList && !drawing, label = "vue") { list ->
                if (list) Results(model, rows, onWhere, { filters = true }, onListing, onProblem) else {
                    ResultsMap(model, handle, drawing, onDrawing, onListing, onProblem)
                }
            }
            if (!drawing) {
                Button(
                    if (asList) "Carte" else "Liste",
                    { graph.set(graph.settings.copy(list = !asList)) },
                    Modifier.align(Alignment.BottomCenter).padding(bottom = if (!asList && model.chosen != null) 128.dp else 16.dp),
                    icon = if (asList) Sax.Map1 else Sax.RowVertical,
                )
            }
        }
    }
    if (filters) FiltersSheet(model, { filters = false })
}

@Composable
private fun SearchBar(model: ExploreModel, onWhere: () -> Unit, onFilters: () -> Unit) {
    val colors = Estate.colors
    val search = model.search
    Column(Modifier.fillMaxWidth().windowInsetsPadding(WindowInsets.statusBars).padding(horizontal = 16.dp, vertical = 10.dp), Arrangement.spacedBy(10.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            Row(
                Modifier.weight(1f).clip(ControlShape).background(colors.surface).border(1.dp, colors.field, ControlShape)
                    .clickable(role = Role.Button, onClickLabel = "Choisir où chercher", onClick = onWhere)
                    .heightIn(min = 52.dp).padding(start = 14.dp, end = if (search.zone == null) 14.dp else 0.dp),
                Arrangement.spacedBy(10.dp), Alignment.CenterVertically,
            ) {
                SaxIcon(if (search.zone == null) Sax.SearchNormal1 else Sax.Location, null, size = 22.dp, filled = search.zone != null, tint = if (search.zone == null) colors.soft else colors.olive)
                val text = search.zone?.label ?: if (search.box != null) "Dans cette partie de la carte" else "Quartier, trajet ou numéro"
                Label(text, Modifier.weight(1f).padding(vertical = 8.dp), if (search.zone == null) Type.body else Type.strong, if (search.zone == null && search.box == null) colors.soft else colors.ink, lines = 2)
                if (search.zone != null || search.box != null) IconAct(Sax.CloseCircle, "Chercher partout", { model.change(search.copy(zone = null, box = null)) }, tint = colors.soft)
            }
            Box {
                IconAct(Sax.Setting4, if (search.filters == 0) "Filtres" else "Filtres, ${search.filters} en place", onFilters, Modifier.defaultMinSize(52.dp, 52.dp), back = colors.surface, line = true)
                if (search.filters > 0) Label(
                    "${search.filters}",
                    Modifier.align(Alignment.TopEnd).padding(2.dp).clip(CircleShape).background(colors.banco).padding(horizontal = 6.dp),
                    Type.smallStrong, colors.ground,
                )
            }
        }
        Deals(search.deal) { model.change(search.copy(deal = it)) }
    }
}

/** Louer ou acheter : deux moitiés d'une même plaque. */
@Composable
fun Deals(deal: String, modifier: Modifier = Modifier, names: Pair<String, String> = "Louer" to "Acheter", onDeal: (String) -> Unit) {
    val colors = Estate.colors
    Row(modifier.fillMaxWidth().clip(ControlShape).background(colors.sunk).padding(3.dp), Arrangement.spacedBy(3.dp)) {
        for ((key, name) in listOf("rent" to names.first, "sale" to names.second)) {
            val on = key == deal
            Box(
                Modifier.weight(1f).clip(RoundedCornerShape(6.dp)).background(if (on) colors.surface else colors.sunk)
                    .then(if (on) Modifier.border(1.dp, colors.line, RoundedCornerShape(6.dp)) else Modifier)
                    .tab(on) { onDeal(key) }.defaultMinSize(minHeight = 48.dp).padding(6.dp),
                contentAlignment = Alignment.Center,
            ) { Label(name, style = if (on) Type.strong else Type.body, color = if (on) colors.olive else colors.soft) }
        }
    }
}

private fun Modifier.tab(on: Boolean, onClick: () -> Unit) = selectable(on, role = Role.Tab, onClick = onClick)

// ── La liste ────────────────────────────────────────────────────────────────

private val SORTS = listOf("recent" to "Récentes", "cheap" to "Moins chères", "dear" to "Plus chères")

@Composable
private fun Results(model: ExploreModel, rows: LazyListState, onWhere: () -> Unit, onFilters: () -> Unit, onListing: (String) -> Unit, onProblem: (String) -> Unit) {
    val cards = model.cards
    LaunchedEffect(rows, model) {
        snapshotFlow { rows.layoutInfo.run { (visibleItemsInfo.lastOrNull()?.index ?: 0) >= totalItemsCount - 4 } }.distinctUntilChanged().filter { it }.collect { model.loadMore() }
    }
    LaunchedEffect(model.search) { rows.scrollToItem(0) }
    LazyColumn(Modifier.fillMaxSize().testTag("résultats"), rows, PaddingValues(16.dp, 4.dp, 16.dp, 88.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        when {
            cards == null && model.problem != null -> item { Trouble(model) }
            cards == null -> items(3) { CardBone() }
            cards.isEmpty() -> item { Nothing(model.search, onWhere, onFilters) { model.change(model.search.cleared()) } }
            else -> {
                item {
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Label(plural(model.total ?: cards.size, "bien", "biens"), style = Type.head)
                        Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), Arrangement.spacedBy(18.dp)) {
                            for ((key, name) in SORTS) {
                                val on = model.search.sort == key
                                Box(Modifier.clip(ControlShape).tab(on) { model.change(model.search.copy(sort = key)) }.heightIn(min = 48.dp), contentAlignment = Alignment.CenterStart) {
                                    Label(name, style = if (on) Type.smallStrong else Type.small, color = if (on) Estate.colors.olive else Estate.colors.soft)
                                }
                            }
                        }
                    }
                }
                model.problem?.let { problem -> item { Banner(problem, Tone.BANCO, icon = Sax.Wifi, action = "Réessayer", onAction = model::refresh) } }
                items(cards, { it.id }) { ListingCard(it, { onListing(it.id) }, Modifier.animateItem(), onProblem) }
                if (model.more) item { CardBone() }
            }
        }
    }
}

@Composable
private fun Trouble(model: ExploreModel) = Notice(Sax.Wifi, "La recherche n'aboutit pas", model.problem.orEmpty(), action = "Réessayer", onAction = model::refresh)

/** Rien trouvé : la suite dépend de ce qui serre le plus. */
@Composable
private fun Nothing(search: Search, onWhere: () -> Unit, onFilters: () -> Unit, onClear: () -> Unit) {
    val somewhere = search.zone != null || search.box != null
    Column {
        Notice(
            Sax.House2, if (somewhere) "Rien dans cette zone" else "Rien pour ces critères",
            if (search.filters > 0) "Vos filtres écartent toutes les annonces. Élargissez le prix ou la surface." else "Aucun bien n'y est publié pour l'instant. Essayez le quartier voisin.",
            action = if (search.filters > 0) "Changer les filtres" else "Chercher ailleurs", onAction = if (search.filters > 0) onFilters else onWhere,
        )
        if (search.filters > 0) Button("Retirer les filtres", onClear, Modifier.align(Alignment.CenterHorizontally), Act.BARE)
    }
}

// ── La carte ────────────────────────────────────────────────────────────────

@Composable
private fun ResultsMap(model: ExploreModel, handle: MapHandle, drawing: Boolean, onDrawing: (Boolean) -> Unit, onListing: (String) -> Unit, onProblem: (String) -> Unit) {
    val graph = LocalGraph.current
    val colors = Estate.colors
    val scope = rememberCoroutineScope()
    var moved by remember { mutableStateOf(false) }
    var me by remember { mutableStateOf<Point?>(null) }
    val whereAmI = rememberWhereAmI { found ->
        when (found) {
            is Found.Here -> { me = found.point; handle.moveTo(found.point, 14.5) }
            Found.Refused -> onProblem("Sans la permission de position, choisissez un quartier dans la recherche.")
            Found.Unknown -> onProblem("Position introuvable. Activez la localisation du téléphone.")
        }
    }
    val zone = model.search.zone
    val shapes = remember(zone) { zone?.shapes().orEmpty() }
    val marks = remember(model.pins, model.chosen) { model.pins.map { Mark(it.id, it.point, it.label, it.id == model.chosen?.id) } }

    // La vue suit une nouvelle recherche, jamais un simple rafraîchissement.
    LaunchedEffect(zone, handle.ready) {
        val points = shapes.flatMap { it.outline }.ifEmpty { listOfNotNull(zone?.center) }
        if (points.size > 1) handle.show(points, PaddingValues(32.dp, 40.dp, 32.dp, 96.dp)) else points.firstOrNull()?.let { handle.moveTo(it, 14.0) }
        moved = false
    }

    Box(Modifier.fillMaxSize()) {
        EstateMap(
            graph.oam, handle, Modifier.fillMaxSize().semantics { contentDescription = "Carte, ${plural(model.pins.size, "bien affiché", "biens affichés")}. La liste montre les mêmes biens." },
            BAMAKO, 11.8, marks, shapes, me = me,
            onMark = { if (!drawing) model.choose(it) },
            onTap = { model.choose(null) },
            onMoved = { moved = true },
        )
        if (drawing) Finger(handle) { points ->
            if (points == null) onProblem("Faites le tour de la zone avec le doigt, sans le lever.") else scope.launch {
                val problem = model.useDrawing(points)
                if (problem == null) onDrawing(false) else onProblem(problem)
            }
        } else {
            Column(Modifier.align(Alignment.TopCenter).padding(12.dp), Arrangement.spacedBy(8.dp), Alignment.CenterHorizontally) {
                AnimatedVisibility(moved, enter = fadeIn() + slideInVertically { -it }, exit = fadeOut() + slideOutVertically { -it }) {
                    Button("Chercher ici", {
                        handle.visible()?.let { model.change(model.search.copy(zone = null, box = it)) }
                        moved = false
                    }, act = Act.LINE, icon = Sax.SearchNormal1)
                }
                Status(model)
            }
            IconAct(Sax.Gps, "Ma position", whereAmI, Modifier.align(Alignment.BottomEnd).padding(end = 16.dp, bottom = if (model.chosen != null) 130.dp else 18.dp), back = colors.surface, line = true)
            AnimatedVisibility(model.chosen != null, Modifier.align(Alignment.BottomCenter), enter = fadeIn() + slideInVertically { it / 2 }, exit = fadeOut()) {
                // Le dernier choix reste dessiné pendant qu'il disparaît.
                val card = remember { mutableStateOf(model.chosen) }.also { state -> model.chosen?.let { state.value = it } }.value
                if (card != null) Box(Modifier.padding(12.dp).widthIn(max = 520.dp).clip(SurfaceShape).background(colors.surface).border(1.dp, colors.line, SurfaceShape)) {
                    ListingLine(card, onOpen = { onListing(card.id) }) { Heart(card, onProblem, plain = true) }
                }
            }
        }
    }
}

/** Ce que la carte montre, ou pourquoi elle ne montre rien. */
@Composable
private fun Status(model: ExploreModel) {
    val colors = Estate.colors
    val total = model.total
    val text = when {
        model.problem != null -> model.problem!!
        total == null || model.busy -> "Recherche…"
        total == 0 -> "Aucun bien ici. Élargissez la recherche."
        model.pins.size < total -> "${plural(total, "bien")}, les ${model.pins.size} plus récents sur la carte"
        else -> plural(total, "bien")
    }
    Row(
        Modifier.clip(ControlShape).background(colors.surface).border(1.dp, colors.line, ControlShape).then(if (model.problem == null) Modifier else Modifier.clickable(onClickLabel = "Réessayer", onClick = model::refresh))
            .heightIn(min = 36.dp).padding(horizontal = 12.dp, vertical = 6.dp),
        Arrangement.spacedBy(8.dp), Alignment.CenterVertically,
    ) {
        if (model.problem != null) SaxIcon(Sax.Refresh2, null, size = 20.dp, tint = colors.banco)
        Label(text, style = Type.smallStrong)
    }
}

// ── Dessiner une zone ───────────────────────────────────────────────────────

@Composable
private fun DrawingBar(onCancel: () -> Unit) {
    Row(Modifier.fillMaxWidth().windowInsetsPadding(WindowInsets.statusBars).padding(start = 20.dp, end = 12.dp, top = 12.dp, bottom = 12.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Label("Entourez votre zone", style = Type.head)
            Soft("Un seul trait, avec le doigt.", style = Type.small)
        }
        Button("Annuler", onCancel, act = Act.LINE)
    }
}

/** Le doigt trace, l'écran convertit. Rend null si le trait est trop court. */
@Composable
private fun Finger(handle: MapHandle, onDone: (List<Point>?) -> Unit) {
    val line = remember { mutableStateListOf<Offset>() }
    val colors = Estate.colors
    val touch = LocalHapticFeedback.current
    Canvas(
        Modifier.fillMaxSize().testTag("dessin").semantics { contentDescription = "Zone de dessin. Sans dessiner, vous pouvez choisir un quartier ou un temps de trajet." }.pointerInput(handle) {
            detectDragGestures(
                onDragStart = { line.clear(); line += it },
                onDragEnd = {
                    touch.performHapticFeedback(HapticFeedbackType.GestureEnd)
                    val points = thin(line, 300).mapNotNull(handle::under)
                    onDone(points.takeIf { it.size >= 8 })
                    if (points.size < 8) line.clear()
                },
                onDragCancel = { line.clear() },
            ) { change, _ ->
                change.consume()
                if ((change.position - line.last()).getDistance() > 6.dp.toPx()) line += change.position
            }
        },
    ) {
        if (line.size < 2) return@Canvas
        val path = Path().apply {
            moveTo(line[0].x, line[0].y)
            line.drop(1).forEach { lineTo(it.x, it.y) }
        }
        drawPath(Path().apply { addPath(path); close() }, colors.olive.copy(alpha = 0.16f))
        drawPath(path, colors.olive, style = Stroke(4.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round))
    }
}

/** Garde au plus [most] points, répartis sur tout le trait. */
internal fun <T> thin(points: List<T>, most: Int): List<T> = if (points.size <= most) points.toList() else List(most) { points[it * points.size / most] }
