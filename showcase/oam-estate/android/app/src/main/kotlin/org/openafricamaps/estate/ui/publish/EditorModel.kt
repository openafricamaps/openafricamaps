package org.openafricamaps.estate.ui.publish

import android.content.ContentResolver
import android.net.Uri
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import java.io.IOException
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import org.openafricamaps.estate.Graph
import org.openafricamaps.estate.data.Draft
import org.openafricamaps.estate.data.Listing
import org.openafricamaps.estate.data.Point
import org.openafricamaps.estate.data.Refused
import org.openafricamaps.estate.data.shrink
import org.openafricamaps.estate.data.toDraft
import org.openafricamaps.estate.maps.Described
import org.openafricamaps.estate.problemOf
import org.openafricamaps.estate.ui.featuresOf
import org.openafricamaps.estate.ui.kind

/** Les étapes, dans l'ordre où l'on décrit un bien à quelqu'un. */
enum class Step(val title: String, val fields: Set<String>) {
    KIND("Quel bien ?", setOf("deal", "kind")),
    PLACE("Où est-il ?", setOf("spot", "hint")),
    DETAILS("Comment est-il ?", setOf("surface", "rooms", "bedrooms", "bathrooms", "floor", "features", "papers")),
    PRICE("À quel prix ?", setOf("price", "advanceMonths", "depositMonths", "feeMonths")),
    PHOTOS("Les photos", setOf("photos")),
    WORDS("Avec vos mots", setOf("title", "description")),
    REVIEW("Tout est bon ?", emptySet()),
}

/** Une annonce en train de s'écrire. Chaque étape s'enregistre : on peut s'arrêter et reprendre demain. */
class EditorModel(private val graph: Graph, private val resolver: ContentResolver, id: String?) : ViewModel() {
    var listing: Listing? by mutableStateOf(null)
        private set
    var draft by mutableStateOf(Draft())
    var step by mutableStateOf(Step.KIND)
        private set
    var problem: String? by mutableStateOf(null)
        private set
    var fields: Map<String, String> by mutableStateOf(emptyMap())
        private set
    var busy by mutableStateOf(false)
        private set
    var loading by mutableStateOf(id != null)
        private set

    /** Les photos en route : combien il en reste. */
    var sending by mutableIntStateOf(0)
        private set
    var described: Described? by mutableStateOf(null)
        private set
    private var look: Job? = null
    val isNew = id == null

    /** Vrai si l'annonce est en ligne : la modifier peut la renvoyer en relecture. */
    val online get() = listing?.card?.status in setOf("published", "paused", "expired")

    init {
        if (id != null) load(id)
    }

    fun load(id: String) {
        viewModelScope.launch {
            loading = true
            problem = problemOf { take(graph.api.listing(id)) }
            loading = false
        }
    }

    private fun take(found: Listing) {
        listing = found
        draft = found.toDraft()
    }

    /** Retire ce qui n'a plus de sens quand le type change : un terrain n'a pas de chambres. */
    fun chooseKind(kind: String) {
        val allowed = featuresOf(kind).map { it.key }
        draft = draft.copy(kind = kind, features = draft.features.filter { it in allowed }).let {
            if (kind == "land") it.copy(rooms = null, bedrooms = null, bathrooms = null, floor = null, furnished = false) else it
        }
    }

    fun chooseDeal(deal: String) {
        draft = if (deal == "sale") draft.copy(deal = deal, advanceMonths = null, depositMonths = null, feeMonths = null, furnished = false) else draft.copy(deal = deal, papers = null)
    }

    /** Le point sous l'épingle. Le nom du quartier rassure : on a visé le bon endroit. */
    fun chooseSpot(spot: Point) {
        draft = draft.copy(spot = spot)
        look?.cancel()
        look = viewModelScope.launch { described = graph.guide.describe(spot) }
    }

    fun go(to: Step) {
        fields = emptyMap()
        problem = null
        step = to
    }

    /** Enregistre, puis passe à la suite. */
    fun next(onLast: () -> Unit = {}) = act {
        save()
        if (step == Step.REVIEW) onLast() else go(Step.entries[step.ordinal + 1])
    }

    private suspend fun save() {
        val clean = draft.copy(title = draft.title.trim(), description = draft.description.trim(), hint = draft.hint.trim())
        val known = listing
        if (known != null && clean == known.toDraft()) return
        take(if (known == null) graph.api.create(clean) else graph.api.edit(known.card.id, clean))
    }

    fun submit(onSent: () -> Unit) = act {
        save()
        listing = graph.api.act(listing!!.card.id, "submit")
        onSent()
    }

    fun addPhotos(chosen: List<Uri>) {
        val id = listing?.card?.id ?: return
        viewModelScope.launch {
            sending += chosen.size
            for (photo in chosen) {
                val failure = problemOf {
                    val jpeg = try {
                        shrink(resolver, photo)
                    } catch (error: IOException) {
                        throw Refused(0, "PHOTO", "Cette photo ne se lit pas. Essayez-en une autre.")
                    }
                    listing = graph.api.addPhoto(id, jpeg)
                }
                sending--
                if (failure != null) problem = failure
            }
        }
    }

    fun first(photo: String) = act {
        val known = listing!!
        listing = graph.api.sortPhotos(known.card.id, listOf(photo) + known.photos.map { it.id }.filter { it != photo })
    }

    fun removePhoto(photo: String) = act { listing = graph.api.removePhoto(listing!!.card.id, photo) }

    private fun act(ask: suspend () -> Unit) {
        if (busy) return
        busy = true
        viewModelScope.launch {
            fields = emptyMap()
            problem = problemOf {
                try {
                    ask()
                } catch (error: Refused) {
                    fields = error.fields
                    // On revient à la première étape qui a un défaut.
                    Step.entries.find { step -> step.fields.any { it in error.fields } }?.let { step = it }
                    throw error
                }
            }
            if (fields.isNotEmpty()) problem = null
            busy = false
        }
    }

    /** « Appartement 3 pièces à louer, Hamdallaye » : un départ, à corriger. */
    fun suggestedTitle(): String = listOfNotNull(
        kind(draft.kind).name, draft.rooms?.let { if (it > 1) "$it pièces" else "1 pièce" }, draft.surface?.takeIf { draft.kind == "land" }?.let { "de $it m²" },
        if (draft.deal == "rent") "à louer" else "à vendre", (described?.locality ?: listing?.card?.locality)?.let { "à $it" },
    ).joinToString(" ").take(90)
}
