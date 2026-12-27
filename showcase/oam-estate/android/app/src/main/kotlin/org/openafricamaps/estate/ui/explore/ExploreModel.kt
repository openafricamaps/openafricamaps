package org.openafricamaps.estate.ui.explore

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch
import org.openafricamaps.estate.Graph
import org.openafricamaps.estate.data.Card
import org.openafricamaps.estate.data.LocalityHit
import org.openafricamaps.estate.data.Pin
import org.openafricamaps.estate.data.Point
import org.openafricamaps.estate.data.Refused
import org.openafricamaps.estate.data.Search
import org.openafricamaps.estate.data.Zone
import org.openafricamaps.estate.problemOf

/** Ce qu'on cherche et ce qu'on a trouvé, pour la carte et pour la liste. */
class ExploreModel(private val graph: Graph) : ViewModel() {
    var search: Search by mutableStateOf(graph.settings.search)
        private set
    var pins: List<Pin> by mutableStateOf(emptyList())
        private set
    var cards: List<Card>? by mutableStateOf(null)
        private set
    var total: Int? by mutableStateOf(null)
        private set
    var problem: String? by mutableStateOf(null)
    var busy by mutableStateOf(false)
        private set
    var more by mutableStateOf(false)
        private set

    /** L'annonce dont on a touché l'épingle. */
    var chosen: Card? by mutableStateOf(null)
        private set
    private var next: String? = null
    private var work: Job? = null
    private var choice: Job? = null

    init {
        refresh()
    }

    fun change(next: Search) {
        // Un équipement ou un papier qui n'a plus de sens ne doit pas vider la liste en silence.
        search = if (next.deal == search.deal) next else next.copy(titled = false, furnished = false, priceMin = null, priceMax = null)
        graph.set(graph.settings.copy(search = search))
        chosen = null
        refresh()
    }

    fun refresh() {
        work?.cancel()
        work = viewModelScope.launch {
            busy = true
            val asked = search
            var gone = false
            problem = try {
                problemOf {
                    try {
                        coroutineScope {
                            val found = async { graph.api.listings(asked) }
                            val map = async { graph.api.pins(asked) }
                            found.await().let {
                                cards = it.listings
                                total = it.total
                                next = it.next
                            }
                            pins = map.await().pins
                        }
                    } catch (error: Refused) {
                        gone = error.status == 410
                        throw error
                    }
                }
            } finally {
                busy = false
            }
            // Une zone de trajet ne se garde que quelques jours : on cherche alors partout.
            if (gone) change(asked.copy(zone = null))
        }
    }

    fun loadMore() {
        val cursor = next ?: return
        if (more || busy) return
        more = true
        val asked = search
        viewModelScope.launch {
            val failure = problemOf {
                val page = graph.api.listings(asked, cursor)
                // La recherche a pu changer pendant l'attente.
                if (asked == search) {
                    cards = cards.orEmpty() + page.listings.filter { new -> cards.orEmpty().none { it.id == new.id } }
                    next = page.next
                }
            }
            if (failure != null) problem = failure
            more = false
        }
    }

    fun choose(id: String?) {
        choice?.cancel()
        if (id == null) {
            chosen = null
            return
        }
        cards?.find { it.id == id }?.let {
            chosen = it
            return
        }
        choice = viewModelScope.launch { problem = problemOf { chosen = graph.api.listing(id).card } ?: problem }
    }

    /** Combien d'annonces donneraient ces réglages. Null si on ne sait pas. */
    suspend fun count(draft: Search): Int? {
        var found: Int? = null
        problemOf { found = graph.api.listings(draft, size = 1).total }
        return found
    }

    suspend fun localities(typed: String): List<LocalityHit> = graph.api.localities(typed, search.deal)

    suspend fun useLocality(hit: LocalityHit): String? = useZone { graph.api.locality(hit.id) }

    suspend fun useTravel(from: Point, name: String, minutes: Int, mode: String): String? = useZone { graph.api.travelZone(from, name, minutes, mode) }

    suspend fun useDrawing(points: List<Point>): String? = useZone { graph.api.drawnZone(points) }

    private suspend fun useZone(ask: suspend () -> Zone): String? = problemOf { change(search.copy(zone = ask(), box = null)) }
}

/** Le numéro d'une plaque : « 1042 », « n° 1042 ». */
fun listingNumber(typed: String): Int? = Regex("""^\s*(?:n\s*[°o]\s*)?(\d{3,7})\s*$""", RegexOption.IGNORE_CASE).find(typed)?.groupValues?.get(1)?.toInt()
