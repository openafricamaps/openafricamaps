package io.github.openafricamaps

import java.net.URLDecoder
import kotlin.time.Duration
import kotlin.time.Duration.Companion.seconds
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer
import mockwebserver3.RecordedRequest

val bamako = GeoPoint(12.6392, -8.0028)
val badalabougou = GeoPoint(12.65, -7.98)

/** A web server that gives the answers it was told, in order. */
class FakeApi : AutoCloseable {
    private val server = MockWebServer().apply { start() }
    val address: String = server.url("/").toString()
    val requestCount: Int get() = server.requestCount

    fun client(apiKey: String? = null, timeout: Duration = 5.seconds, maxRetries: Int = 2) =
        OamClient(address, apiKey, timeout, maxRetries)

    fun answer(body: String, status: Int = 200, vararg headers: Pair<String, String>) {
        val answer = MockResponse.Builder().code(status).body(body)
        headers.forEach { (name, value) -> answer.addHeader(name, value) }
        server.enqueue(answer.build())
    }

    fun answer(response: MockResponse) = server.enqueue(response)

    fun data(json: String) = answer("""{"data":$json,"meta":{},"attribution":[]}""")

    fun taken(): RecordedRequest = server.takeRequest()

    override fun close() = server.close()
}

/** The path and the query, readable: `/v1/places?q=a b`. */
val RecordedRequest.readable: String get() = URLDecoder.decode(target.replace("+", "%2B"), "UTF-8")

val RecordedRequest.json: JsonObject get() = oamJson.parseToJsonElement(body!!.utf8()).jsonObject
