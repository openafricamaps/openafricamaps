package org.openafricamaps.estate.data

import java.io.IOException

import kotlin.coroutines.resumeWithException
import kotlin.time.Instant
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonObjectBuilder
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.encodeToJsonElement
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlinx.serialization.json.add
import okhttp3.Call
import okhttp3.Callback
import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response

val json = Json {
    ignoreUnknownKeys = true
    explicitNulls = false
    // Le serveur attend tout le formulaire, valeurs de départ comprises.
    encodeDefaults = true
}

/** Le serveur a refusé, avec une phrase à montrer telle quelle. */
class Refused(val status: Int, val code: String, override val message: String, val fields: Map<String, String> = emptyMap()) : Exception(message)

@Serializable
private class Refusal(val code: String = "FAILED", val message: String = "Une erreur est survenue.", val fields: Map<String, String> = emptyMap())

/** Le serveur d'OAM-Estate. Une panne de réseau lève une [IOException], un refus un [Refused]. */
class EstateApi(base: String, private val http: OkHttpClient, private val token: () -> String?, private val onSignedOut: () -> Unit = {}) {
    private val base: HttpUrl = base.toHttpUrl()

    fun photo(path: String): String = base.resolve(path).toString()

    // ── Chercher ────────────────────────────────────────────────────────────

    suspend fun listings(search: Search, cursor: String? = null, size: Int = 20): Page =
        get("listings", search.parameters() + listOfNotNull("sort" to search.sort, "size" to "$size", cursor?.let { "cursor" to it }))

    suspend fun pins(search: Search): Pins = get("listings/pins", search.parameters())
    suspend fun numbered(number: Int): Card? = get<Page>("listings", listOf("number" to "$number")).listings.firstOrNull()
    suspend fun listing(id: String): Listing = get("listings/$id")
    suspend fun around(id: String): List<Around> = get("listings/$id/around")
    suspend fun trip(id: String, from: Point, mode: String): Trip = send("POST", "listings/$id/trip", body { put("from", json.encodeToJsonElement(from)); put("mode", mode) })
    suspend fun localities(typed: String, deal: String): List<LocalityHit> = get("localities", listOf("q" to typed, "deal" to deal))
    suspend fun locality(id: String): Zone = get("localities/$id")
    suspend fun travelZone(from: Point, name: String, minutes: Int, mode: String): Zone = send(
        "POST", "zones/travel",
        body { put("from", json.encodeToJsonElement(from)); put("name", name); put("minutes", minutes); put("mode", mode) },
    )

    suspend fun drawnZone(points: List<Point>): Zone = send("POST", "zones/drawn", body { put("points", json.encodeToJsonElement(points)) })

    // ── Le compte ───────────────────────────────────────────────────────────

    suspend fun askCode(phone: String): CodeSent = send("POST", "sign-in/code", body { put("phone", phone) })
    suspend fun signIn(phone: String, code: String, name: String?, kind: String?): SignedIn =
        send("POST", "sign-in", body { put("phone", phone); put("code", code); put("name", name); put("kind", kind) })

    suspend fun signOut(): Unit = send("POST", "sign-out")
    suspend fun me(): Me = get("me")
    suspend fun updateMe(name: String, kind: String, whatsapp: Boolean): Me = send("PATCH", "me", body { put("name", name); put("kind", kind); put("whatsapp", whatsapp) })
    suspend fun deleteMe(): Unit = send("DELETE", "me")
    suspend fun favorites(): List<Card> = get("favorites")
    suspend fun favorite(id: String, kept: Boolean): Unit = send(if (kept) "PUT" else "DELETE", "favorites/$id")

    // ── Mes annonces ────────────────────────────────────────────────────────

    suspend fun mine(): List<Card> = get("my/listings")
    suspend fun create(draft: Draft): Listing = send("POST", "my/listings", json.encodeToString(draft))
    suspend fun edit(id: String, draft: Draft): Listing = send("PUT", "my/listings/$id", json.encodeToString(draft))
    suspend fun delete(id: String): Unit = send("DELETE", "my/listings/$id")

    /** `submit`, `pause`, `resume`, `close` ou `renew`. */
    suspend fun act(id: String, action: String): Listing = send("POST", "my/listings/$id/$action")

    suspend fun addPhoto(id: String, jpeg: ByteArray): Listing = send(
        "POST", "my/listings/$id/photos",
        MultipartBody.Builder().setType(MultipartBody.FORM).addFormDataPart("photo", "photo.jpg", jpeg.toRequestBody("image/jpeg".toMediaType())).build(),
    )

    suspend fun sortPhotos(id: String, photos: List<String>): Listing = send("PUT", "my/listings/$id/photos", body { putJsonArray("photos") { photos.forEach { add(it) } } })
    suspend fun removePhoto(id: String, photo: String): Listing = send("DELETE", "my/listings/$id/photos/$photo")

    // ── Les échanges ────────────────────────────────────────────────────────

    suspend fun phone(id: String): PhoneNumber = send("POST", "listings/$id/phone")
    suspend fun write(id: String, text: String): Thread = send("POST", "listings/$id/messages", body { put("text", text) })
    suspend fun report(id: String, reason: String, details: String): Unit = send("POST", "listings/$id/reports", body { put("reason", reason); put("details", details) })
    suspend fun conversations(): List<Conversation> = get("conversations")
    suspend fun unread(): Int = get<Unread>("conversations/unread").unread
    suspend fun thread(id: String): Thread = get("conversations/$id")
    suspend fun reply(conversation: String, text: String): Thread = send("POST", "conversations/$conversation/messages", body { put("text", text) })
    suspend fun askVisit(conversation: String, at: Instant): Thread = send("POST", "conversations/$conversation/messages", body { put("visitAt", at.toString()) })
    suspend fun answerVisit(message: Long, accepted: Boolean): Thread = send("POST", "visits/$message/answer", body { put("accepted", accepted) })
    suspend fun block(conversation: String, blocked: Boolean): Thread = send("POST", "conversations/$conversation/block", body { put("blocked", blocked) })

    @Serializable
    private class Unread(val unread: Int)

    // ── Le transport ────────────────────────────────────────────────────────

    private fun body(build: JsonObjectBuilder.() -> Unit) = JsonObject(buildJsonObject(build).filterValues { it != kotlinx.serialization.json.JsonNull }).toString()

    private suspend inline fun <reified T> get(path: String, query: List<Pair<String, String>> = emptyList()): T = read(call("GET", path, query, null))

    private suspend inline fun <reified T> send(method: String, path: String, body: String? = null): T = read(call(method, path, emptyList(), body?.toRequestBody(JSON)))

    private suspend inline fun <reified T> send(method: String, path: String, body: RequestBody): T = read(call(method, path, emptyList(), body))

    private suspend inline fun <reified T> read(text: String): T = if (T::class == Unit::class) Unit as T else withContext(Dispatchers.Default) {
        try {
            json.decodeFromString<T>(text)
        } catch (error: SerializationException) {
            // Un portail Wi-Fi répond « 200 » avec sa propre page : pour l'application, c'est une panne de réseau.
            throw IOException("Réponse illisible", error)
        }
    }

    private suspend fun call(method: String, path: String, query: List<Pair<String, String>>, body: RequestBody?): String {
        val url = base.newBuilder().addPathSegments("v1/$path").apply { query.forEach { (name, value) -> addQueryParameter(name, value) } }.build()
        val request = Request.Builder().url(url)
            .method(method, body ?: ByteArray(0).toRequestBody().takeIf { method == "POST" || method == "PUT" || method == "PATCH" })
            .apply { token()?.let { header("Authorization", "Bearer $it") } }
            .build()
        val response = http.newCall(request).await()
        return withContext(Dispatchers.IO) {
            response.use {
                val text = it.body.string()
                if (it.isSuccessful) return@use text
                if (it.code == 401 && request.header("Authorization") != null) onSignedOut()
                val refusal = runCatching { json.decodeFromString<Refusal>(text) }.getOrElse { Refusal() }
                throw Refused(it.code, refusal.code, refusal.message, refusal.fields)
            }
        }
    }

    private companion object {
        val JSON = "application/json".toMediaType()
    }
}

private suspend fun Call.await(): Response = suspendCancellableCoroutine { waiting ->
    waiting.invokeOnCancellation { cancel() }
    enqueue(object : Callback {
        override fun onFailure(call: Call, e: IOException) = waiting.resumeWithException(e)
        override fun onResponse(call: Call, response: Response) = waiting.resume(response) { _, unread, _ -> unread.close() }
    })
}
