package org.openafricamaps.estate

import androidx.activity.ComponentActivity
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.performScrollToIndex
import androidx.compose.ui.test.performTextInput
import androidx.test.ext.junit.runners.AndroidJUnit4
import kotlin.test.assertContains
import kotlin.test.assertEquals
import kotlin.test.assertTrue
import kotlin.time.Clock
import kotlin.time.Duration.Companion.days
import kotlinx.coroutines.runBlocking
import mockwebserver3.MockResponse
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.openafricamaps.estate.data.Card
import org.openafricamaps.estate.data.CodeSent
import org.openafricamaps.estate.data.Conversation
import org.openafricamaps.estate.data.LocalityHit
import org.openafricamaps.estate.data.Message
import org.openafricamaps.estate.data.OwnPlace
import org.openafricamaps.estate.data.Page
import org.openafricamaps.estate.data.PhoneNumber
import org.openafricamaps.estate.data.Point
import org.openafricamaps.estate.data.SignedIn
import org.openafricamaps.estate.data.Thread
import org.openafricamaps.estate.data.Trip
import org.openafricamaps.estate.data.Zone
import org.openafricamaps.estate.data.json
import org.robolectric.Shadows.shadowOf

/** Les écrans entiers, devant un serveur de papier qui tombe en panne quand on le lui demande. */
@RunWith(AndroidJUnit4::class)
class ScreensTest {
    @get:Rule(order = 0) val server = PaperServer()
    @get:Rule(order = 1) val rule = createAndroidComposeRule<ComponentActivity>()

    private fun open(list: Boolean = true, signedIn: Boolean = false, before: (Graph) -> Unit = {}): Graph {
        server.answer("GET favorites", emptyList<Card>())
        server.answer("GET conversations/unread", mapOf("unread" to 0))
        val graph = paperGraph(rule.activity, server.url)
        graph.set(graph.settings.copy(list = list))
        if (signedIn) graph.session.enter(SignedIn("jeton", AWA))
        before(graph)
        rule.show(graph)
        return graph
    }

    @Test
    fun `une panne se dit, et se reessaie`() {
        server.cut("GET listings")
        open()
        rule.see("La recherche n'aboutit pas")
        server.answer("GET listings", Page(listOf(card()), 1))
        rule.tap("Réessayer")
        rule.see("Appartement 3 pièces à Hamdallaye")
    }

    @Test
    fun `sans resultat, l'ecran propose de relacher les filtres`() {
        server.answer("GET listings", Page(emptyList(), 0))
        val graph = open { it.set(it.settings.copy(search = it.settings.search.copy(priceMax = 5_000))) }
        rule.see("Rien pour ces critères")
        server.answer("GET listings", Page(listOf(card()), 1))
        rule.tap("Retirer les filtres")
        rule.see("Appartement 3 pièces à Hamdallaye")
        assertEquals(0, graph.settings.search.filters)
    }

    @Test
    fun `la liste charge sa suite`() {
        server.on("GET listings") { request ->
            val more = request.url.queryParameter("cursor") != null
            val page = if (more) Page(listOf(card("z", "La dernière annonce")), 9) else Page(List(8) { card("c$it", "Annonce $it") }, 9, "suite")
            MockResponse.Builder().body(json.encodeToString(page)).build()
        }
        open()
        rule.see("Annonce 0")
        rule.onNode(hasTestTag("résultats")).performScrollToIndex(8)
        rule.waitUntil(10_000) { server.asked("GET listings").any { "cursor=suite" in it.first } }
    }

    @Test
    fun `une zone expiree laisse chercher partout`() {
        server.on("GET listings") { request ->
            if (request.url.queryParameter("zone") != null) MockResponse.Builder().code(410).body("""{"code":"ZONE_GONE","message":"Cette zone a expiré.","fields":{}}""").build()
            else MockResponse.Builder().body(json.encodeToString(Page(listOf(card()), 1))).build()
        }
        val graph = open { it.set(it.settings.copy(search = it.settings.search.copy(zone = Zone("z9", "travel", "20 min à moto de Travail")))) }
        rule.see("Appartement 3 pièces à Hamdallaye")
        assertEquals(null, graph.settings.search.zone)
    }

    @Test
    fun `un quartier devient la zone de recherche`() {
        server.answer("GET localities", listOf(LocalityHit("l1", "Hamdallaye", "Bamako", 4, Point(12.63, -8.02))))
        server.answer("GET localities/l1", Zone("l1", "locality", "Hamdallaye", center = Point(12.63, -8.02)))
        open()
        rule.tap("Quartier, trajet ou numéro")
        rule.tap("Hamdallaye")
        rule.see("Chercher partout")
        rule.waitUntil(10_000) { server.asked("GET listings").any { "locality=l1" in it.first } }
        rule.waitUntil(10_000) { server.asked("GET listings/pins").any { "locality=l1" in it.first } }
    }

    @Test
    fun `les favoris se lisent sans reseau`() {
        server.cut("GET favorites")
        val graph = open()
        runBlocking { graph.favorites.toggle(card()) }
        rule.tap("Favoris")
        rule.see("Appartement 3 pièces à Hamdallaye")
        rule.see("Ces favoris ne sont que sur ce téléphone.")
    }

    @Test
    fun `une annonce retiree ne laisse pas un ecran vide`() {
        server.refuse("GET listings/a1", 404, "NOT_FOUND", "Cette annonce n'est plus en ligne.")
        open()
        rule.tapText("Appartement 3 pièces à Hamdallaye")
        rule.see("Cette annonce n'est plus là")
        rule.tap("Revenir")
        rule.see("Récentes")
    }

    @Test
    fun `mon trajet se calcule, et sa panne n'efface pas la fiche`() {
        server.refuse("POST listings/a1/trip", 503, "MAPS_UNAVAILABLE", "La carte ne répond pas. Réessayez dans un moment.")
        open { it.places.write(listOf(OwnPlace("Travail", Point(12.65, -8.0)))) }
        rule.tapText("Appartement 3 pièces à Hamdallaye")
        rule.tap("Travail")
        rule.see("La carte ne répond pas")
        server.answer("POST listings/a1/trip", Trip(18, 6_400, listOf(Point(12.65, -8.0), Point(12.63, -8.02))))
        rule.tap("Réessayer")
        rule.see("18 min depuis Travail, 6,4 km par la route")
        assertContains(server.asked("POST listings/a1/trip").last().second, "\"mode\":\"motorcycle\"")
    }

    @Test
    fun `appeler ouvre le clavier du telephone avec le numero`() {
        server.answer("POST listings/a1/phone", PhoneNumber("+22370000010", true))
        open(signedIn = true)
        rule.tapText("Appartement 3 pièces à Hamdallaye")
        rule.tap("Appeler")
        rule.see("Écrire sur WhatsApp")
        assertEquals("tel:+22370000010", shadowOf(rule.activity).nextStartedActivity.dataString)
    }

    @Test
    fun `un nouveau numero donne son nom, un mauvais code se dit`() {
        server.answer("POST sign-in/code", CodeSent("+22370000001", true, 300))
        server.refuse("POST sign-in", 422, "INVALID", "Des champs sont à revoir.", """{"code":"Ce code n'est pas le bon."}""")
        val graph = open()
        rule.tap("Compte")
        rule.tap("Me connecter")
        rule.onNode(hasText("Recevoir un code")).assertIsNotEnabled()
        rule.onNode(hasSetTextAction()).performTextInput("70 00 00 01")
        rule.tap("Recevoir un code")
        rule.see("Bienvenue")
        rule.onNode(hasSetTextAction() and hasText("Code")).performTextInput("123456")
        rule.onNode(hasSetTextAction() and hasText("Votre nom")).performTextInput("Awa Coulibaly")
        rule.tap("Entrer")
        rule.see("Ce code n'est pas le bon.")
        server.answer("POST sign-in", SignedIn("jeton", AWA))
        rule.tap("Entrer")
        rule.see("Mes annonces")
        assertEquals("Awa Coulibaly", graph.session.me?.name)
    }

    @Test
    fun `une visite s'accepte dans l'echange`() {
        val soon = Clock.System.now() + 2.days
        fun thread(answer: String?) = Thread(
            Conversation("t1", card(), "Moussa Diarra", owner = true, unread = 1, last = Message(2, false, "", soon, answer, START)),
            listOf(Message(1, false, "Bonjour", createdAt = START), Message(2, false, "", soon, answer, START)),
        )
        server.answer("GET conversations", listOf(thread(null).conversation))
        server.answer("GET conversations/t1", thread(null))
        server.on("POST visits/2/answer") {
            server.answer("GET conversations/t1", thread("accepted"))
            MockResponse.Builder().body(json.encodeToString(thread("accepted"))).build()
        }
        open(signedIn = true)
        rule.tap("Messages")
        rule.tapText("Moussa Diarra")
        rule.see("Visite proposée")
        rule.tap("Accepter")
        rule.see("Acceptée")
        assertContains(server.asked("POST visits/2/answer").single().second, "true")
    }

    @Test
    fun `une session perdue ramene a la connexion`() {
        server.refuse("GET my/listings", 401, "SIGNED_OUT", "Reconnectez-vous.")
        open(signedIn = true)
        rule.tap("Publier")
        rule.see("Louez ou vendez votre bien")
        assertTrue(server.asked("GET my/listings").isNotEmpty())
    }
}
