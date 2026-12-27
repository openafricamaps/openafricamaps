package org.openafricamaps.estate

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import androidx.exifinterface.media.ExifInterface
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import java.io.File
import java.io.IOException
import kotlin.test.assertContains
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.builtins.ListSerializer
import mockwebserver3.MockResponse
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.openafricamaps.estate.data.Card
import org.openafricamaps.estate.data.Draft
import org.openafricamaps.estate.data.Drawer
import org.openafricamaps.estate.data.Mine
import org.openafricamaps.estate.data.Point
import org.openafricamaps.estate.data.Refused
import org.openafricamaps.estate.data.SignedIn
import org.openafricamaps.estate.data.json
import org.openafricamaps.estate.data.shrink
import org.openafricamaps.estate.data.toDraft
import org.openafricamaps.estate.ui.publish.EditorModel

@RunWith(AndroidJUnit4::class)
class DataTest {
    @get:Rule val server = PaperServer()
    private val context = ApplicationProvider.getApplicationContext<Context>()
    private fun graph() = paperGraph(context, server.url)

    @Test
    fun `la session survit a la fermeture, son jeton jamais en clair`() = runBlocking {
        server.answer("GET favorites", emptyList<Card>())
        graph().signIn(SignedIn("jeton-secret", AWA))
        assertFalse("jeton-secret" in File(context.filesDir, "session.json").readText())
        val again = graph()
        assertEquals("Awa Coulibaly", again.session.me?.name)
        server.answer("GET me", AWA)
        again.api.me()
        assertEquals("jeton-secret", again.session.token)
        again.signedOut()
        assertNull(graph().session.me)
    }

    @Test
    fun `un jeton refuse ferme la session`() = runBlocking {
        server.answer("GET favorites", emptyList<Card>())
        val graph = graph()
        graph.signIn(SignedIn("vieux", AWA))
        server.refuse("GET my/listings", 401, "SIGNED_OUT", "Reconnectez-vous.")
        val refused = assertFailsWith<Refused> { graph.api.mine() }
        assertEquals("Reconnectez-vous.", refused.message)
        assertNull(graph.session.me)
    }

    @Test
    fun `un refus garde ses champs, une page d'erreur donne une phrase`() = runBlocking {
        server.refuse("POST my/listings", 422, "INVALID", "Des champs sont à revoir.", """{"price":"Écrivez le prix en francs CFA."}""")
        assertEquals("Écrivez le prix en francs CFA.", assertFailsWith<Refused> { graph().api.create(Draft()) }.fields["price"])
        server.on("GET me") { MockResponse.Builder().code(502).body("<html>Bad gateway</html>").build() }
        assertEquals("Une erreur est survenue.", assertFailsWith<Refused> { graph().api.me() }.message)
        server.on("GET me") { MockResponse.Builder().body("<html>Bienvenue sur le Wi-Fi de l'hôtel</html>").build() }
        assertEquals("Pas de réseau. Réessayez dans un moment.", problemOf { graph().api.me() })
        server.cut("GET me")
        assertFailsWith<IOException> { graph().api.me() }
        assertEquals("Pas de réseau. Réessayez dans un moment.", problemOf { graph().api.me() })
    }

    @Test
    fun `un brouillon part entier, sans ses champs vides`() = runBlocking {
        server.answer("POST my/listings", listing())
        graph().api.create(Draft(spot = Point(12.6, -8.0)))
        val sent = server.asked("POST my/listings").single().second
        assertContains(sent, "\"deal\":\"rent\"")
        assertContains(sent, "\"kind\":\"apartment\"")
        assertFalse("price" in sent)
    }

    @Test
    fun `les favoris d'avant la connexion rejoignent le compte`() = runBlocking {
        val graph = graph()
        assertNull(graph.favorites.toggle(card("a1")))
        assertTrue(server.received.isEmpty(), "Sans compte, rien ne part")
        assertTrue("a1" in graph().favorites, "Ils restent sur le téléphone")
        var kept = listOf(card("b2"))
        server.on("GET favorites") { MockResponse.Builder().body(json.encodeToString(kept)).build() }
        server.on("PUT favorites/a1") { kept = kept + card("a1"); MockResponse.Builder().code(204).build() }
        graph.signIn(SignedIn("jeton", AWA))
        assertEquals(setOf("a1", "b2"), graph.favorites.cards.map { it.id }.toSet())
    }

    @Test
    fun `un coeur refuse par le serveur revient en arriere`() = runBlocking {
        server.answer("GET favorites", emptyList<Card>())
        val graph = graph()
        graph.signIn(SignedIn("jeton", AWA))
        server.refuse("PUT favorites/a1", 404, "NOT_FOUND", "Cette annonce n'est plus en ligne.")
        assertEquals("Cette annonce n'est plus en ligne.", graph.favorites.toggle(card("a1")))
        assertFalse("a1" in graph.favorites)
    }

    @Test
    fun `un fichier abime se lit comme vide`() {
        val file = File(context.filesDir, "abime.json").apply { writeText("[{\"id\":") }
        val drawer = Drawer(file, ListSerializer(Card.serializer()), emptyList())
        assertTrue(drawer.read().isEmpty())
        drawer.write(listOf(card()))
        assertEquals(listOf(card()), Drawer(file, ListSerializer(Card.serializer()), emptyList()).read())
    }

    @Test
    fun `une photo part reduite, droite et sans position`() = runBlocking {
        val file = File(context.cacheDir, "photo.jpg")
        val image = Bitmap.createBitmap(3000, 1000, Bitmap.Config.ARGB_8888).apply { eraseColor(0xFF336699.toInt()) }
        file.outputStream().use { image.compress(Bitmap.CompressFormat.JPEG, 90, it) }
        ExifInterface(file).run {
            setAttribute(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_ROTATE_90.toString())
            setLatLong(12.63, -8.02)
            saveAttributes()
        }
        val sent = shrink(context.contentResolver, Uri.fromFile(file))
        val size = BitmapFactory.decodeByteArray(sent, 0, sent.size)
        assertEquals(1600, size.height)
        assertTrue(size.width in 530..536)
        assertNull(ExifInterface(sent.inputStream()).latLong)
        val text = File(context.cacheDir, "faux.jpg").apply { writeText("pas une photo") }
        assertFailsWith<IOException> { shrink(context.contentResolver, Uri.fromFile(text)) }
        Unit
    }

    @Test
    fun `une annonce qui change de type perd ce qui n'a plus de sens`() {
        val model = EditorModel(graph(), context.contentResolver, null)
        model.draft = Draft(rooms = 3, bedrooms = 2, floor = 1, furnished = true, features = listOf("water", "air_conditioning"), advanceMonths = 2)
        model.chooseKind("land")
        assertEquals(Draft(kind = "land", features = listOf("water"), advanceMonths = 2), model.draft)
        model.chooseDeal("sale")
        assertNull(model.draft.advanceMonths)
        model.draft = model.draft.copy(surface = 400)
        assertEquals("Terrain de 400 m² à vendre", model.suggestedTitle())
    }

    @Test
    fun `une annonce lue redonne le meme formulaire`() {
        val mine = listing().copy(mine = Mine(spot = Point(12.6392, -8.0029), showPhone = false))
        val draft = mine.toDraft()
        assertEquals(Point(12.6392, -8.0029), draft.spot)
        assertEquals(150_000, assertNotNull(draft.price))
        assertFalse(draft.showPhone)
    }
}
