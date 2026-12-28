package io.github.openafricamaps.android

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.clearText
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalInspectionMode
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.platform.UriHandler
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextClearance
import androidx.compose.ui.test.performTextInput
import androidx.test.ext.junit.runners.AndroidJUnit4
import io.github.openafricamaps.CategoryRef
import io.github.openafricamaps.GeoPoint
import io.github.openafricamaps.OamApiException
import io.github.openafricamaps.OamClient
import io.github.openafricamaps.Place
import java.io.IOException
import kotlin.test.assertEquals
import kotlin.test.assertIs
import kotlin.time.Duration.Companion.seconds
import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer
import org.junit.After
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

private val center = GeoPoint(12.6392, -8.0028)
private const val RUE = """{"source":"osm","type":"way","id":"w1","name":"Rue 14",
  "displayName":"Rue 14, Hamdallaye","location":{"latitude":12.6392,"longitude":-8.0028}}"""
private const val UNKNOWN = """{"source":"local","type":"admin_area","id":"a1","name":"Rue sans centre"}"""

@RunWith(AndroidJUnit4::class)
@Config(sdk = [36])
class WidgetsTest {
    @get:Rule
    val compose = createComposeRule()

    private val server = MockWebServer()
    private val client by lazy { OamClient(server.url("/").toString(), timeout = 5.seconds, maxRetries = 0) }
    private val field get() = compose.onNode(hasSetTextAction())

    @Before
    fun start() = server.start()

    @After
    fun stop() = server.close()

    private fun answer(body: String, status: Int = 200) =
        server.enqueue(MockResponse.Builder().code(status).body(body).build())

    private fun waitForText(text: String) =
        compose.waitUntil(5_000) { compose.onAllNodesWithText(text).fetchSemanticsNodes().isNotEmpty() }

    @Test
    fun `suggests once the user pauses, and gives back the choice`() {
        answer("""{"data":[$RUE,$UNKNOWN]}""")
        var chosen: OamSuggestion? = null
        var near by mutableStateOf(center)
        val state = TextFieldState()
        compose.setContent {
            MaterialTheme { OamSearchField(client, onSelected = { chosen = it }, state = state, near = near) }
        }
        field.performTextInput("ru")
        compose.mainClock.advanceTimeBy(1000)
        assertEquals(0, server.requestCount)
        field.performTextInput("e")
        compose.mainClock.advanceTimeBy(100)
        field.performTextInput(" 14")
        waitForText("Hamdallaye")
        assertEquals(1, server.requestCount)
        assertEquals("/v1/places/autocomplete?q=rue%2014&at=12.6392%2C-8.0028&limit=6", server.takeRequest().target)
        compose.onAllNodesWithText("Rue sans centre").assertCountEquals(0)

        compose.onNodeWithText("Rue 14").performClick()
        compose.waitForIdle()
        assertEquals(OamSuggestion("Rue 14", center, "w1", "Hamdallaye"), chosen)
        assertEquals("Rue 14, Hamdallaye", state.text.toString())
        compose.onAllNodesWithText("Hamdallaye").assertCountEquals(0)

        // Neither the choice nor a new position is something the user typed.
        near = GeoPoint(12.7, -8.0)
        compose.mainClock.advanceTimeBy(1000)
        compose.waitForIdle()
        assertEquals(1, server.requestCount)
        compose.runOnIdle { state.clearText() }
        compose.waitForIdle()
        assertEquals(1, server.requestCount)
    }

    @Test
    fun `uses the fallback without a network, else reports`() {
        val down = OamClient("http://localhost:1", timeout = 5.seconds)
        var error: Exception? = null
        var fallback by mutableStateOf<(suspend (String, GeoPoint?) -> List<OamSuggestion>)?>(
            { text, _ -> listOf(OamSuggestion("Trouvé $text", center)) },
        )
        compose.setContent {
            MaterialTheme { OamSearchField(down, onSelected = {}, fallback = fallback, onError = { error = it }) }
        }
        field.performTextInput("marche")
        waitForText("Trouvé marche")
        assertEquals(null, error)

        fallback = null
        field.performTextClearance()
        field.performTextInput("marché")
        compose.waitUntil(5_000) { error != null }
        assertIs<IOException>(error)
    }

    @Test
    fun `does not hide a refusal behind the fallback`() {
        answer("""{"error":{"code":"INVALID_API_KEY","message":"No."}}""", 401)
        var error: Exception? = null
        compose.setContent {
            MaterialTheme {
                OamSearchField(client, {}, fallback = { _, _ -> error("not here") }, onError = { error = it })
            }
        }
        field.performTextInput("marche")
        compose.waitUntil(5_000) { error != null }
        assertEquals("INVALID_API_KEY", assertIs<OamApiException>(error).code)
    }

    @Test
    fun `says what is known of each place`() {
        val places = listOf(
            Place(
                "n1",
                "Pharmacie du Fleuve",
                center,
                address = "Rue 14",
                category = CategoryRef("c1", "Pharmacie", "pharmacie"),
                isOpenNow = true,
                distanceMeters = 1234.0,
            ),
            // Twice the same id must not stop the app.
            Place("n1", "Sans détail", center),
        )
        var tapped: Place? = null
        var scrollable by mutableStateOf(true)
        compose.setContent {
            MaterialTheme {
                if (scrollable) {
                    OamPlacesList(places, onClick = { tapped = it }, openLabel = "Ouvert")
                } else {
                    Column(Modifier.verticalScroll(rememberScrollState())) {
                        OamPlacesList(places, openLabel = "Ouvert", scrollable = false)
                    }
                }
            }
        }
        compose.onNodeWithText("Pharmacie · Rue 14 · Ouvert", useUnmergedTree = true).assertIsDisplayed()
        compose.onNodeWithText("1.2 km", useUnmergedTree = true).assertIsDisplayed()
        compose.onNodeWithText("Pharmacie du Fleuve").performClick()
        assertEquals(places[0], tapped)
        scrollable = false
        compose.onNodeWithText("Sans détail").assertIsDisplayed()
    }

    private val opened = mutableListOf<String>()
    private val badge get() = compose.onNodeWithContentDescription("© OpenStreetMap", substring = true)

    private fun showCredits(content: @Composable () -> Unit) {
        val links = object : UriHandler {
            override fun openUri(uri: String) {
                opened += uri
            }
        }
        compose.setContent {
            // The map engine needs a device: here only what is around it.
            CompositionLocalProvider(
                LocalInspectionMode provides true,
                LocalUriHandler provides links,
                content = content,
            )
        }
    }

    @Test
    fun `the credits are the icon only, and name OpenStreetMap in their window`() {
        var shown by mutableStateOf(true)
        showCredits { OamMap(client, center, lang = "fr", showCredits = shown) }
        compose.onNodeWithText("OpenStreetMap", substring = true).assertDoesNotExist()
        badge.assertIsDisplayed().performClick()
        compose.onNodeWithText("Rues et lieux").assertIsDisplayed()
        compose.onNodeWithText("© OpenStreetMap contributors · ODbL 1.0").performClick()
        compose.onNodeWithText("OCHA COD-AB", substring = true).performClick()
        compose.onNodeWithText("Toutes les licences").performClick()
        assertEquals(
            listOf(
                "https://www.openstreetmap.org/copyright",
                "https://data.humdata.org/dashboards/cod",
                server.url("/legal").toString(),
            ),
            opened,
        )
        compose.onNodeWithText("Fermer").performClick()
        compose.onNodeWithText("Rues et lieux").assertDoesNotExist()
        shown = false
        badge.assertDoesNotExist()
    }

    @Test
    @Config(qualifiers = "en-w320dp-h240dp")
    fun `the window of the credits speaks the language of the phone, and scrolls`() {
        showCredits { OamMap(client, center, theme = OamMapTheme.DARK, style = "{}") }
        badge.performClick()
        compose.onNodeWithText("Streets and places").assertIsDisplayed()
        compose.onNodeWithText("Close").performScrollTo().performClick()
        compose.onNodeWithText("Streets and places").assertDoesNotExist()
    }
}
