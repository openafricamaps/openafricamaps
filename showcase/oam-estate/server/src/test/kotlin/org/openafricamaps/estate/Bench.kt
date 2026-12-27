package org.openafricamaps.estate

import io.ktor.client.HttpClient
import io.ktor.client.request.HttpRequestBuilder
import io.ktor.client.request.forms.formData
import io.ktor.client.request.forms.submitFormWithBinaryData
import io.ktor.client.request.header
import io.ktor.client.request.request
import io.ktor.client.request.setBody
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.Headers
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpMethod
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import io.ktor.server.testing.testApplication
import java.awt.Color
import java.awt.image.BufferedImage
import java.io.ByteArrayOutputStream
import java.io.File
import java.sql.DriverManager
import javax.imageio.ImageIO
import kotlin.test.assertEquals
import kotlin.time.Clock
import kotlin.time.Duration
import kotlin.time.Instant
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonObjectBuilder
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonObject
import org.openafricamaps.estate.core.Config
import org.openafricamaps.estate.core.Db
import org.openafricamaps.estate.maps.Around
import org.openafricamaps.estate.maps.Maps
import org.openafricamaps.estate.maps.MapsUnavailable
import org.openafricamaps.estate.maps.Point
import org.openafricamaps.estate.maps.Shape
import org.openafricamaps.estate.maps.Spot
import org.openafricamaps.estate.maps.Trip

val MARKET = Point(12.6392, -8.0029)
val HILL = Point(12.6192, -7.9930)

/** Une carte de deux quartiers, séparés par le fleuve, qu'on peut éteindre. */
class PaperMaps : Maps {
    var silent = false
    var asked = 0

    private fun ask() {
        asked++
        if (silent) throw MapsUnavailable("éteinte")
    }

    override suspend fun describe(point: Point): Spot {
        ask()
        val north = point.latitude > 12.63
        return Spot(if (north) "north" else "south", if (north) "Bamako Coura" else "Badalabougou", "Bamako", "ML", "À 40 m au nord de la Pharmacie du Fleuve", "7C4HJXQW+MR")
    }

    override suspend fun boundary(id: String, name: String, country: String): Shape {
        ask()
        return square(if (id == "north") MARKET else HILL, 0.009)
    }

    override suspend fun reach(from: Point, minutes: Int, mode: Maps.Mode): Shape? {
        ask()
        return if (from.latitude > 20) null else square(from, minutes * 0.001)
    }

    override suspend fun trip(from: Point, to: Point, mode: Maps.Mode): Trip? {
        ask()
        return if (from.latitude > 20) null else Trip(12, 4_300, listOf(from, to))
    }

    override suspend fun around(point: Point): List<Around> {
        ask()
        return listOf(Around("pharmacie", 3, "Pharmacie du Fleuve", 240))
    }

    private fun square(center: Point, half: Double) = Shape(
        listOf(listOf(listOf(-1 to -1, 1 to -1, 1 to 1, -1 to 1).map { (x, y) -> Point(center.latitude + y * half, center.longitude + x * half) })),
        approximate = true,
    )
}

class Watch(var now: Instant = Clock.System.now()) : Clock {
    override fun now() = now
    fun pass(time: Duration) {
        now += time
    }
}

/** Le vrai serveur, sur une vraie base vidée avant chaque test. */
class Bench(val http: HttpClient, val services: Services, val maps: PaperMaps, val watch: Watch, val texts: MutableList<Pair<String, String>>) {
    inner class Person(val token: String?, val id: String, val phone: String) {
        suspend fun get(path: String) = send(HttpMethod.Get, path)
        suspend fun post(path: String, body: JsonObjectBuilder.() -> Unit = {}) = send(HttpMethod.Post, path, buildJsonObject(body))
        suspend fun put(path: String, body: JsonElement? = null) = send(HttpMethod.Put, path, body)
        suspend fun patch(path: String, body: JsonObjectBuilder.() -> Unit) = send(HttpMethod.Patch, path, buildJsonObject(body))
        suspend fun delete(path: String) = send(HttpMethod.Delete, path)

        private suspend fun send(method: HttpMethod, path: String, body: JsonElement? = null) = http.request("/v1$path") {
            this.method = method
            sign()
            if (body != null) {
                contentType(ContentType.Application.Json)
                setBody(body.toString())
            }
        }

        private fun HttpRequestBuilder.sign() = token?.let { header(HttpHeaders.Authorization, "Bearer $it") }

        suspend fun photo(listing: String, bytes: ByteArray = picture()): HttpResponse = http.submitFormWithBinaryData(
            "/v1/my/listings/$listing/photos",
            formData {
                append("photo", bytes, Headers.build { append(HttpHeaders.ContentType, "image/jpeg"); append(HttpHeaders.ContentDisposition, "filename=\"p.jpg\"") })
            },
        ) { sign() }

        /** Une annonce complète, encore en brouillon. */
        suspend fun draft(at: Point = HILL, change: Map<String, JsonElement> = emptyMap()): String {
            val made = send(HttpMethod.Post, "/my/listings", listing(at, change)).ok(HttpStatusCode.Created)
            val id = made["card"]["id"].text
            photo(id).ok(HttpStatusCode.Created)
            return id
        }

        suspend fun published(at: Point = HILL, change: Map<String, JsonElement> = emptyMap()): String {
            val id = draft(at, change)
            post("/my/listings/$id/submit").ok()
            moderator().post("/moderation/listings/$id/decision") { put("decision", "publish") }.ok()
            return id
        }
    }

    val nobody = Person(null, "", "")
    private var team: Person? = null

    suspend fun person(phone: String, name: String = "Awa", kind: String = "person"): Person {
        nobody.post("/sign-in/code") { put("phone", phone) }.ok()
        val signed = nobody.post("/sign-in") {
            put("phone", phone); put("code", texts.last().second); put("name", name); put("kind", kind)
        }.ok()
        return Person(signed["token"].text, signed["me"]["id"].text, signed["me"]["phone"].text)
    }

    suspend fun moderator(): Person = team ?: person("+22370009000", "Relecture").also {
        services.db.tx { run("update members set role = 'moderator' where phone = ?", it.phone) }
        team = it
    }

    companion object {
        private val DATABASE = System.getenv("TEST_DATABASE") ?: "oam_estate_test"
        private val SERVER = System.getenv("DATABASE_URL")?.substringBeforeLast('/') ?: "jdbc:postgresql://127.0.0.1:5545"

        private val config = Config.read(
            mapOf("DATABASE_URL" to "$SERVER/$DATABASE", "FILES_DIR" to "build/test-files", "OAM_URL" to (System.getenv("OAM_URL") ?: "http://127.0.0.1:3005/v1")),
            File("aucun"),
        )

        private val db: Db by lazy {
            check(DATABASE.endsWith("_test")) { "La base des tests est vidée : son nom doit finir par _test." }
            DriverManager.getConnection("$SERVER/oam_estate", config.databaseUser, config.databasePassword).use { connection ->
                val known = connection.createStatement().executeQuery("select 1 from pg_database where datname = '$DATABASE'").next()
                if (!known) connection.createStatement().execute("create database $DATABASE")
            }
            Db(config.databaseUrl, config.databaseUser, config.databasePassword, size = 4).also { it.migrate() }
        }

        fun run(block: suspend Bench.() -> Unit) = testApplication {
            db.tx { run("truncate members, login_codes, localities, zones, surroundings, journal restart identity cascade") }
            val maps = PaperMaps()
            val watch = Watch()
            val texts = mutableListOf<Pair<String, String>>()
            val services = Services(config, db, maps, { phone, text -> texts += phone to text.take(6) }, watch)
            application { estate(services) }
            Bench(createClient { expectSuccess = false }, services, maps, watch, texts).block()
        }

        fun listing(at: Point = HILL, change: Map<String, JsonElement> = emptyMap()) = JsonObject(
            buildJsonObject {
                put("deal", "rent")
                put("kind", "apartment")
                put("title", "Appartement 3 pièces")
                put("description", "Salon ouvert, deux chambres, cuisine fermée. Immeuble calme.")
                put("price", 200_000)
                put("advanceMonths", 1)
                put("depositMonths", 2)
                put("surface", 80)
                put("rooms", 3)
                put("exact", true)
                putJsonObject("spot") { put("latitude", at.latitude); put("longitude", at.longitude) }
            } + change,
        )

        fun picture(width: Int = 900, height: Int = 600, format: String = "jpeg"): ByteArray {
            val image = BufferedImage(width, height, BufferedImage.TYPE_INT_RGB)
            image.createGraphics().apply { color = Color.ORANGE; fillRect(0, 0, width, height / 2); dispose() }
            return ByteArrayOutputStream().also { ImageIO.write(image, format, it) }.toByteArray()
        }
    }
}

suspend fun HttpResponse.ok(status: HttpStatusCode = HttpStatusCode.OK): JsonElement {
    val body = bodyAsText()
    assertEquals(status, this.status, body)
    return if (body.startsWith("{") || body.startsWith("[")) estateJson.parseToJsonElement(body) else JsonNull
}

/** Vérifie un refus et rend son corps. */
suspend fun HttpResponse.refused(status: Int, code: String): JsonElement {
    val body = bodyAsText()
    assertEquals(status, this.status.value, body)
    return estateJson.parseToJsonElement(body).also { assertEquals(code, it["code"].text) }
}

operator fun JsonElement?.get(name: String): JsonElement? = (this as? JsonObject)?.jsonObject?.get(name)
val JsonElement?.text: String get() = this!!.jsonPrimitive.content
val JsonElement?.number: Int get() = this!!.jsonPrimitive.int
val JsonElement?.items: JsonArray get() = this!!.jsonArray
