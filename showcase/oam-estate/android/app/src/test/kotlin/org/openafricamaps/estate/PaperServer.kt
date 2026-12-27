package org.openafricamaps.estate

import mockwebserver3.Dispatcher
import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer
import mockwebserver3.RecordedRequest
import org.junit.rules.ExternalResource
import org.openafricamaps.estate.data.Card
import org.openafricamaps.estate.data.Listing
import org.openafricamaps.estate.data.Me
import org.openafricamaps.estate.data.Owner
import org.openafricamaps.estate.data.Page
import org.openafricamaps.estate.data.Photo
import org.openafricamaps.estate.data.Pin
import org.openafricamaps.estate.data.Pins
import org.openafricamaps.estate.data.Point
import org.openafricamaps.estate.data.json
import kotlin.time.Instant

val START: Instant = Instant.parse("2026-12-20T09:00:00Z")

fun card(id: String = "a1", title: String = "Appartement 3 pièces à Hamdallaye", price: Long? = 150_000, deal: String = "rent", kind: String = "apartment") =
    Card(id, 1042, "published", deal, kind, title, price, surface = 80, rooms = 3, locality = "Hamdallaye", area = "Bamako", point = Point(12.63, -8.02), publishedAt = START)

fun listing(card: Card = card()) = Listing(
    card, "Un appartement clair, au premier étage.", 2, 2, 1, card.price?.let { it * 5 }, floor = 1, features = listOf("water"),
    photos = listOf(Photo("p1", "/photos/p1.jpg", "/photos/p1-s.jpg", 1600, 1200)), owner = Owner("o1", "Moussa Diarra", "person", START, 3), hasPhone = true,
)

val AWA = Me("m1", "+22370000001", "Awa Coulibaly", "person", "member", false)

/** Un serveur de papier : chaque test dit ce qu'il répond, et lit ce qu'il a reçu. */
class PaperServer : ExternalResource() {
    private val server = MockWebServer()
    private val answers = LinkedHashMap<String, (RecordedRequest) -> MockResponse>()
    val received = mutableListOf<Pair<String, String>>()
    val url get() = "http://127.0.0.1:${server.port}"

    override fun before() {
        server.dispatcher = object : Dispatcher() {
            override fun dispatch(request: RecordedRequest): MockResponse {
                val path = "${request.method} ${request.url.encodedPath.removePrefix("/v1/")}"
                synchronized(received) { received += path + (request.url.encodedQuery?.let { "?$it" } ?: "") to (request.body?.utf8() ?: "") }
                return synchronized(answers) { answers[path] }?.invoke(request) ?: refusal(404, "NOT_FOUND", "Cette page n'existe pas.")
            }
        }
        server.start()
        answer("GET listings", Page(listOf(card()), 1))
        answer("GET listings/pins", Pins(listOf(Pin("a1", Point(12.63, -8.02), false, 150_000, "rent", "apartment")), 1))
        answer("GET listings/a1", listing())
        answer("GET localities", emptyList<String>())
    }

    override fun after() = server.close()

    fun on(path: String, answer: (RecordedRequest) -> MockResponse) = synchronized(answers) { answers[path] = answer }

    inline fun <reified T> answer(path: String, body: T) = json.encodeToString(body).let { text -> on(path) { MockResponse.Builder().addHeader("Content-Type", "application/json").body(text).build() } }

    fun refuse(path: String, status: Int, code: String, message: String, fields: String = "{}") = on(path) { refusal(status, code, message, fields) }

    /** Coupe la ligne, comme un téléphone qui perd le réseau. */
    fun cut(path: String) = on(path) { MockResponse.Builder().onResponseStart(mockwebserver3.SocketEffect.CloseSocket()).build() }

    fun asked(path: String) = synchronized(received) { received.filter { it.first.substringBefore('?') == path } }

    private fun refusal(status: Int, code: String, message: String, fields: String = "{}") =
        MockResponse.Builder().code(status).body("""{"code":"$code","message":"$message","fields":$fields}""").build()
}
