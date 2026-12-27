package org.openafricamaps.estate

import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import io.github.openafricamaps.OamClient
import java.io.File
import java.io.IOException
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.CancellationException
import kotlinx.serialization.Serializable
import kotlinx.serialization.builtins.ListSerializer
import okhttp3.OkHttpClient
import org.openafricamaps.estate.data.Card
import org.openafricamaps.estate.data.Drawer
import org.openafricamaps.estate.data.EstateApi
import org.openafricamaps.estate.data.KeystoreVault
import org.openafricamaps.estate.data.OwnPlace
import org.openafricamaps.estate.data.Refused
import org.openafricamaps.estate.data.Search
import org.openafricamaps.estate.data.Session
import org.openafricamaps.estate.data.SignedIn
import org.openafricamaps.estate.data.Vault
import org.openafricamaps.estate.maps.Guide
import org.openafricamaps.estate.maps.OamGuide
import org.openafricamaps.estate.ui.theme.Look

@Serializable
data class Settings(val look: Look = Look.SYSTEM, val search: Search = Search(), val list: Boolean = false)

/** Tout ce que les écrans partagent. Un test en construit un autre, avec un serveur de papier. */
class Graph(
    context: Context,
    apiUrl: String = BuildConfig.API_URL,
    mapsUrl: String = BuildConfig.MAPS_URL,
    mapsKey: String = BuildConfig.MAPS_KEY,
    vault: Vault = KeystoreVault(),
    guide: Guide? = null,
) {
    private val folder: File = context.filesDir
    val http: OkHttpClient = OkHttpClient.Builder().connectTimeout(12, TimeUnit.SECONDS).readTimeout(25, TimeUnit.SECONDS).writeTimeout(60, TimeUnit.SECONDS).build()
    val session = Session(folder, vault)
    val api = EstateApi(apiUrl, http, { session.token }, ::signedOut)
    val oam = OamClient(mapsUrl, mapsKey.ifEmpty { null })
    val guide: Guide = guide ?: OamGuide(oam)
    val favorites = Favorites(Drawer(File(folder, "favorites.json"), ListSerializer(Card.serializer()), emptyList()), api, session)
    val places = Drawer(File(folder, "places.json"), ListSerializer(OwnPlace.serializer()), emptyList())
    private val saved = Drawer(File(folder, "settings.json"), Settings.serializer(), Settings())

    var settings: Settings by mutableStateOf(saved.read())
        private set
    var unread by mutableIntStateOf(0)
        private set

    fun set(settings: Settings) {
        this.settings = settings
        saved.write(settings)
    }

    suspend fun signIn(signed: SignedIn) {
        session.enter(signed)
        attempt { favorites.sync() }
        countUnread()
    }

    /** Quitte le compte sur ce téléphone, même sans réseau. */
    suspend fun signOut() {
        attempt { api.signOut() }
        signedOut()
    }

    fun signedOut() {
        session.leave()
        favorites.clear()
        unread = 0
    }

    suspend fun countUnread() {
        if (session.me != null) attempt { unread = api.unread() }
    }
}

/** Les favoris : sur le téléphone d'abord, donc lisibles sans réseau, et sur le compte dès qu'il y en a un. */
class Favorites(private val drawer: Drawer<List<Card>>, private val api: EstateApi, private val session: Session) {
    var cards: List<Card> by mutableStateOf(drawer.read())
        private set

    operator fun contains(id: String) = cards.any { it.id == id }

    /** Change tout de suite, puis prévient le serveur. Rend la phrase d'un échec, et remet comme avant. */
    suspend fun toggle(card: Card): String? {
        val before = cards
        val kept = card.id !in this
        keep(if (kept) listOf(card.copy(favorite = true)) + cards else cards.filter { it.id != card.id })
        if (session.me == null) return null
        val problem = problemOf { api.favorite(card.id, kept) }
        if (problem != null) keep(before)
        return problem
    }

    /** Envoie ceux d'avant la connexion, puis prend la liste du compte. */
    suspend fun sync() {
        if (session.me == null) return
        val known = api.favorites()
        val onlyHere = cards.filter { card -> known.none { it.id == card.id } }
        // Une annonce partie entre-temps est refusée : les autres passent quand même.
        onlyHere.forEach { attempt { api.favorite(it.id, true) } }
        keep(if (onlyHere.isEmpty()) known else api.favorites())
    }

    fun clear() = keep(emptyList())

    private fun keep(next: List<Card>) {
        cards = next
        drawer.write(next)
    }
}

/** Une panne de réseau ou un refus, en une phrase. Null si tout va bien. */
suspend fun problemOf(block: suspend () -> Unit): String? = try {
    block()
    null
} catch (error: CancellationException) {
    throw error
} catch (error: Refused) {
    error.message
} catch (_: IOException) {
    "Pas de réseau. Réessayez dans un moment."
}

/** Pour ce qui peut attendre la prochaine fois. */
suspend fun attempt(block: suspend () -> Unit) {
    problemOf(block)
}

val LocalGraph = staticCompositionLocalOf<Graph> { error("Aucun Graph") }
