package org.openafricamaps.estate.accounts

import java.io.IOException
import kotlin.time.Duration.Companion.seconds
import kotlin.time.toJavaDuration
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.openafricamaps.estate.core.Config

fun interface SmsSender {
    /** Lève une [IOException] si le message n'est pas parti. */
    suspend fun send(phone: String, text: String)
}

/** Une passerelle qui accepte `{to, from, text}` en JSON. Les autres s'ajoutent ici. */
class HttpSmsSender(private val gateway: Config.Sms.Http) : SmsSender {
    private val http = OkHttpClient.Builder().callTimeout(10.seconds.toJavaDuration()).build()

    override suspend fun send(phone: String, text: String) = withContext(Dispatchers.IO) {
        val body = buildJsonObject {
            put("to", phone)
            put("from", gateway.sender)
            put("text", text)
        }
        val request = Request.Builder().url(gateway.url).post(body.toString().toRequestBody("application/json".toMediaType()))
        gateway.token?.let { request.header("Authorization", "Bearer $it") }
        http.newCall(request.build()).execute().use {
            if (!it.isSuccessful) throw IOException("La passerelle SMS a répondu ${it.code}")
        }
    }
}
