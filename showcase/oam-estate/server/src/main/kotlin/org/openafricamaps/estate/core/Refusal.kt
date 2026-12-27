package org.openafricamaps.estate.core

import io.ktor.http.HttpStatusCode
import java.util.UUID
import kotlinx.serialization.Serializable

/** Une demande refusée, avec une phrase que l'application peut montrer telle quelle. */
class Refusal(
    val status: HttpStatusCode,
    val code: String,
    override val message: String,
    val fields: Map<String, String> = emptyMap(),
) : Exception(message) {
    // Un refus est une réponse, pas une panne : sa pile d'appels ne sert à personne.
    override fun fillInStackTrace(): Throwable = this
}

@Serializable
data class RefusalBody(val code: String, val message: String, val fields: Map<String, String> = emptyMap())

fun notFound(what: String = "Cette annonce n'existe pas, ou n'est plus en ligne."): Nothing =
    throw Refusal(HttpStatusCode.NotFound, "NOT_FOUND", what)

fun conflict(code: String, message: String): Nothing = throw Refusal(HttpStatusCode.Conflict, code, message)

fun forbidden(message: String): Nothing = throw Refusal(HttpStatusCode.Forbidden, "FORBIDDEN", message)

/** Rassemble toutes les erreurs d'un formulaire avant de refuser. */
class Checks {
    private val fields = linkedMapOf<String, String>()

    fun field(name: String, valid: Boolean, message: String) {
        if (!valid) fields.putIfAbsent(name, message)
    }

    fun end() {
        if (fields.isNotEmpty()) {
            throw Refusal(HttpStatusCode.UnprocessableEntity, "INVALID", fields.values.first(), fields)
        }
    }
}

fun check(block: Checks.() -> Unit) = Checks().apply(block).end()

fun idOf(value: String?): UUID = try {
    UUID.fromString(value)
} catch (_: IllegalArgumentException) {
    notFound()
}
