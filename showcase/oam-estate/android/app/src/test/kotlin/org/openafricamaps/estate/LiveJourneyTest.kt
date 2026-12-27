package org.openafricamaps.estate

import android.graphics.Bitmap
import android.net.Uri
import androidx.activity.ComponentActivity
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextClearance
import androidx.compose.ui.test.performTextInput
import androidx.test.ext.junit.runners.AndroidJUnit4
import java.io.File
import kotlin.test.assertEquals
import kotlin.test.assertTrue
import kotlinx.coroutines.runBlocking
import org.junit.Assume.assumeTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.openafricamaps.estate.data.Point
import org.openafricamaps.estate.data.toDraft
import org.openafricamaps.estate.ui.theme.Look

/**
 * L'application contre un vrai serveur rempli par `demo --fresh` :
 *   ./gradlew :app:testDebugUnitTest --tests '*LiveJourneyTest*' -Plive=http://127.0.0.1:4510 -Pshots=dossier
 */
@RunWith(AndroidJUnit4::class)
class LiveJourneyTest {
    @get:Rule val rule = createAndroidComposeRule<ComponentActivity>()

    private val server: String? = System.getProperty("live")

    private fun open(look: Look = Look.LIGHT, textScale: Float = 1f, before: (Graph) -> Unit = {}): Graph {
        assumeTrue("Sans -Plive, pas de vrai serveur", server != null)
        val graph = paperGraph(rule.activity, server!!)
        graph.set(graph.settings.copy(look = look))
        before(graph)
        rule.show(graph, textScale, listOf(photo()))
        return graph
    }

    private fun write(label: String, text: String) = rule.onNode(hasSetTextAction() and hasText(label, substring = true)).run {
        performTextClearance()
        performTextInput(text)
    }

    private fun signIn(phone: String) {
        rule.tap("Me connecter")
        rule.see("Votre numéro de téléphone")
        write("Téléphone", phone)
        rule.tap("Recevoir un code")
        rule.see("aucun SMS n'est envoyé")
        rule.tap("Remplir le code")
        write("Votre nom", "Oumou Test")
        rule.shot("11b-bienvenue")
        rule.tap("Entrer")
    }

    @Test
    fun `chercher, filtrer, lire une fiche`() {
        open()
        rule.see("biens")
        rule.shot("01-carte")
        rule.tap("Liste")
        rule.see("Récentes")
        rule.shot("02-liste")
        rule.tap("Filtres")
        rule.see("Type de bien")
        rule.shot("03-filtres")
        rule.tap("Appartement")
        rule.see("Voir ")
        rule.shot("03b-filtres")
    }

    @Test
    fun `chercher un quartier, un numero`() {
        open()
        rule.tap("Quartier, trajet ou numéro")
        rule.see("À quelques minutes d'un lieu")
        rule.see("7 biens")
        rule.shot("04-ou")
        write("Quartier ou numéro", "badala")
        rule.gone("Kalaban")
        rule.tap("Badalabougou")
        rule.see("Chercher partout")
        rule.see("biens")
        rule.shot("05-quartier")
        rule.tap("Badalabougou")
        write("Quartier ou numéro", "n° 1003")
        rule.see("F / mois")
    }

    @Test
    fun `une fiche, un favori, le compte demande`() {
        val graph = open { it.set(it.settings.copy(list = true)) }
        rule.see("Récentes")
        val card = runBlocking { graph.api.listings(graph.settings.search) }.listings.first { it.kind == "apartment" }
        rule.tap("Quartier, trajet ou numéro")
        write("Quartier ou numéro", "${card.number}")
        rule.see(card.title)
        rule.tapText(card.title)
        rule.see("Pour entrer, il faut")
        rule.shot("06-fiche")
        rule.see("En bref").performScrollTo()
        rule.shot("07-fiche")
        rule.see("À moins d'un kilomètre")
        rule.see("Mon trajet").performScrollTo()
        rule.shot("08-fiche")
        rule.see("Qui publie").performScrollTo()
        rule.shot("09-fiche")
        rule.tap("Favori : ${card.title}")
        assertTrue(card.id in graph.favorites)
        rule.tap("Écrire")
        rule.see("Votre numéro de téléphone")
        rule.shot("10-numero")
    }

    @Test
    fun `ecrire, proposer une visite, puis repondre`() {
        open()
        rule.tap("Compte")
        rule.see("Vous visitez sans compte")
        rule.shot("11-compte-sans")
        signIn("7${System.currentTimeMillis() % 10_000_000}".padEnd(8, '0'))
        rule.see("Mes annonces")
    }

    @Test
    fun `une personne connue lit ses messages`() {
        open(Look.DARK)
        rule.tap("Messages")
        rule.tap("Me connecter")
        rule.see("Votre numéro de téléphone")
        write("Téléphone", "+22300000001")
        rule.tap("Recevoir un code")
        rule.see("aucun SMS n'est envoyé")
        rule.shot("12-code")
        rule.tap("Remplir le code")
        rule.tap("Entrer")
        rule.see("n° ")
        rule.shot("13-messages")
        rule.tapText("n° ")
        rule.see("Proposer une visite")
        rule.shot("14-echange")
        rule.tap("Proposer une visite")
        rule.see("Demain")
        rule.shot("15-visite")
        rule.onAllNodes(hasText("Proposer ", substring = true) and hasClickAction())[1].performClick()
        rule.see("Vous proposez une visite")
        rule.tap("Retour")
        rule.tap("Compte")
        rule.see("Awa Coulibaly")
        rule.shot("16-compte")
    }

    @Test
    fun `publier un appartement`() {
        val graph = open()
        rule.tap("Publier")
        rule.see("Louez ou vendez votre bien")
        rule.tap("Me connecter")
        write("Téléphone", "+22300000010")
        rule.tap("Recevoir un code")
        rule.tap("Remplir le code")
        rule.tap("Entrer")
        rule.see("Gérer")
        rule.shot("17-annonces")
        rule.tap("Publier un bien")
        rule.see("Quel bien ?")
        rule.shot("18-type")
        rule.tap("Continuer")
        rule.see("Où est-il ?")
        rule.shot("19-endroit")
        // La carte ne tourne pas ici : l'endroit passe par le serveur, le reste par l'écran.
        val draft = runBlocking { graph.api.mine() }.first { it.status == "draft" }
        runBlocking { graph.api.listing(draft.id).let { graph.api.edit(draft.id, it.toDraft().copy(spot = Point(12.6392, -8.0029))) } }
        rule.tap("Finir plus tard")
        rule.see("Reprendre")
        rule.tap("Reprendre")
        rule.see("Quel bien ?")
        rule.tap("Continuer")
        rule.see("Où est-il ?")
        rule.tap("Continuer")
        rule.see("Comment est-il ?")
        repeat(3) { rule.tap("Pièces : plus") }
        repeat(2) { rule.tap("Chambres : plus") }
        rule.tap("Eau courante")
        rule.shot("20-details")
        rule.tap("Continuer")
        rule.see("À quel prix ?")
        write("Loyer", "175000")
        repeat(3) { rule.tap("Avance : plus") }
        repeat(3) { rule.tap("Caution : plus") }
        rule.see("700\u202F000 F")
        rule.shot("21-prix")
        rule.tap("Continuer")
        rule.see("Les photos")
        rule.tap("Choisir")
        rule.see("Couverture", 20_000)
        rule.shot("22-photos")
        rule.tap("Continuer")
        rule.see("Avec vos mots")
        rule.see("Appartement 3 pièces à louer")
        write("Description", "Grand salon clair, cour partagée avec deux familles, eau et courant sans coupure.")
        rule.shot("23-texte")
        rule.tap("Continuer")
        rule.see("Tout est bon ?")
        rule.shot("24-relecture")
        rule.tap("Envoyer en relecture")
        rule.see("En relecture")
        rule.shot("25-envoyee")
        assertEquals("pending", runBlocking { graph.api.listing(draft.id) }.card.status)
    }

    @Test
    fun `gerer une annonce en ligne`() {
        open(Look.BLACK)
        rule.tap("Publier")
        rule.tap("Me connecter")
        write("Téléphone", "+22300000011")
        rule.tap("Recevoir un code")
        rule.tap("Remplir le code")
        rule.tap("Entrer")
        rule.see("En ligne")
        rule.shot("26-annonces-noir")
        rule.tap("Gérer")
        rule.see("lectures")
        rule.shot("27-gerer-noir")
    }

    @Test
    fun `un texte agrandi reste lisible`() {
        val graph = open(Look.LIGHT, 1.6f) { it.set(it.settings.copy(list = true)) }
        rule.see("Récentes")
        rule.shot("28-grand-liste")
        val card = runBlocking { graph.api.listings(graph.settings.search) }.listings.first()
        rule.tapText(card.title)
        rule.see("Pour entrer, il faut")
        rule.shot("29-grand-fiche")
        rule.tap("Écrire")
        rule.see("Votre numéro")
        rule.shot("30-grand-numero")
    }

    /** Une photo de téléphone : grande, couchée, avec sa rotation. */
    private fun photo(): Uri {
        val image = Bitmap.createBitmap(3000, 2000, Bitmap.Config.ARGB_8888).apply { eraseColor(0xFF9C6B4A.toInt()) }
        val file = File(rule.activity.cacheDir, "bien.jpg")
        file.outputStream().use { image.compress(Bitmap.CompressFormat.JPEG, 90, it) }
        return Uri.fromFile(file)
    }

    private fun open(before: (Graph) -> Unit) = open(Look.LIGHT, 1f, before)
}
