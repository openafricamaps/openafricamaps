package org.openafricamaps.estate.core

import java.io.File

/** Tout ce qui change d'une installation à l'autre. Lu une fois, au démarrage. */
class Config(
    val production: Boolean,
    val host: String,
    val port: Int,
    val databaseUrl: String,
    val databaseUser: String,
    val databasePassword: String,
    val files: File,
    /** Sert à déplacer les positions approximatives. Sa fuite les rendrait retrouvables. */
    val secret: String,
    val mapsUrl: String,
    val mapsKey: String?,
    val sms: Sms,
    val dialCode: String,
    val listingDays: Long,
    val trustProxy: Boolean,
) {
    sealed interface Sms {
        /** Le code revient dans la réponse, et l'écran dit qu'aucun SMS n'est parti. Refusé en production. */
        data object Screen : Sms

        /** Une passerelle qui accepte un POST JSON `{to, from, text}`. */
        class Http(val url: String, val token: String?, val sender: String) : Sms
    }

    companion object {
        const val DEV_SECRET = "changez-moi-avant-toute-mise-en-ligne"

        fun read(environment: Map<String, String> = System.getenv(), file: File = File(".env")): Config {
            val values = fromFile(file) + environment
            fun text(name: String, default: String? = null): String =
                values[name]?.trim()?.ifEmpty { null } ?: default ?: error("La variable $name manque. Voir .env.example.")
            fun maybe(name: String) = values[name]?.trim()?.ifEmpty { null }

            val production = text("ESTATE_ENV", "development") == "production"
            val config = Config(
                production = production,
                host = text("HOST", "0.0.0.0"),
                port = text("PORT", "4500").toInt(),
                databaseUrl = text("DATABASE_URL", "jdbc:postgresql://127.0.0.1:5545/oam_estate"),
                databaseUser = text("DATABASE_USER", "oam_estate"),
                databasePassword = text("DATABASE_PASSWORD", "oam_estate"),
                files = File(text("FILES_DIR", "files")),
                secret = text("APP_SECRET", if (production) null else DEV_SECRET),
                mapsUrl = text("OAM_URL", "http://localhost:3005/v1"),
                mapsKey = maybe("OAM_API_KEY"),
                sms = when (val mode = text("SMS_MODE", "screen")) {
                    "screen" -> Sms.Screen
                    "http" -> Sms.Http(text("SMS_URL"), maybe("SMS_TOKEN"), text("SMS_SENDER", "OAM Estate"))
                    else -> error("SMS_MODE vaut « screen » ou « http », pas « $mode ».")
                },
                dialCode = text("DIAL_CODE", "223"),
                listingDays = text("LISTING_DAYS", "60").toLong(),
                trustProxy = text("TRUST_PROXY", "false").toBooleanStrict(),
            )
            if (production) {
                check(config.sms != Sms.Screen) { "SMS_MODE=screen donne le code à n'importe qui : réglez une passerelle SMS." }
                check(config.secret != DEV_SECRET && config.secret.length >= 32) { "APP_SECRET doit être à vous, et faire 32 caractères au moins." }
            }
            return config
        }

        private fun fromFile(file: File): Map<String, String> =
            if (!file.isFile) emptyMap() else file.readLines()
                .map { it.trim() }
                .filter { it.isNotEmpty() && !it.startsWith("#") && '=' in it }
                .associate { it.substringBefore('=').trim() to it.substringAfter('=').trim().removeSurrounding("\"") }
    }
}
