package org.openafricamaps.estate

import io.github.openafricamaps.OamClient
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.serialization.kotlinx.json.json
import io.ktor.server.application.Application
import io.ktor.server.application.ApplicationCall
import io.ktor.server.application.install
import io.ktor.server.auth.Authentication
import io.ktor.server.auth.bearer
import io.ktor.server.plugins.BadRequestException
import io.ktor.server.plugins.bodylimit.RequestBodyLimit
import io.ktor.server.plugins.calllogging.CallLogging
import io.ktor.server.plugins.compression.Compression
import io.ktor.server.plugins.compression.gzip
import io.ktor.server.plugins.compression.matchContentType
import io.ktor.server.plugins.contentnegotiation.ContentNegotiation
import io.ktor.server.plugins.defaultheaders.DefaultHeaders
import io.ktor.server.plugins.forwardedheaders.XForwardedHeaders
import io.ktor.server.plugins.origin
import io.ktor.server.plugins.ratelimit.RateLimit
import io.ktor.server.plugins.ratelimit.RateLimitName
import io.ktor.server.plugins.statuspages.StatusPages
import io.ktor.server.request.httpMethod
import io.ktor.server.request.path
import io.ktor.server.response.respond
import io.ktor.server.routing.routing
import java.io.File
import kotlin.time.Clock
import kotlin.time.Duration.Companion.hours
import kotlin.time.Duration.Companion.minutes
import kotlinx.serialization.json.Json
import org.openafricamaps.estate.accounts.Accounts
import org.openafricamaps.estate.accounts.HttpSmsSender
import org.openafricamaps.estate.accounts.Member
import org.openafricamaps.estate.accounts.SmsSender
import org.openafricamaps.estate.core.Config
import org.openafricamaps.estate.core.Db
import org.openafricamaps.estate.core.Refusal
import org.openafricamaps.estate.core.RefusalBody
import org.openafricamaps.estate.listings.Listings
import org.openafricamaps.estate.listings.Photos
import org.openafricamaps.estate.listings.Places
import org.openafricamaps.estate.listings.Search
import org.openafricamaps.estate.maps.Maps
import org.openafricamaps.estate.maps.MapsUnavailable
import org.openafricamaps.estate.maps.OamMaps
import org.openafricamaps.estate.moderation.Moderation
import org.openafricamaps.estate.talks.Talks
import org.slf4j.LoggerFactory
import org.slf4j.event.Level

/** Les services et leurs liens. Les tests remplacent la carte, l'envoi de SMS et l'heure. */
class Services(
    val config: Config,
    val db: Db,
    maps: Maps = OamMaps(OamClient(config.mapsUrl, config.mapsKey)),
    sms: SmsSender? = (config.sms as? Config.Sms.Http)?.let(::HttpSmsSender),
    clock: Clock = Clock.System,
) {
    val accounts = Accounts(db, config, sms, clock)
    val photos = Photos(File(config.files, "photos"))
    val places = Places(db, maps, clock)
    val search = Search(db)
    val listings = Listings(db, config, places, photos, clock)
    val talks = Talks(db, clock)
    val moderation = Moderation(db, config, listings, clock)
}

val estateJson = Json {
    ignoreUnknownKeys = true
    // Un champ absent se lit comme null dans les applications : la réponse est plus légère.
    explicitNulls = false
    encodeDefaults = true
}

/** La personne d'un jeton valable, gardée pendant la demande. */
class Reader(val member: Member, val token: String)

fun Application.estate(services: Services) {
    val log = LoggerFactory.getLogger("estate")
    if (services.config.trustProxy) install(XForwardedHeaders)
    install(CallLogging) {
        level = Level.INFO
        filter { !it.request.path().startsWith("/photos/") && it.request.path() != "/health" }
        // Ni la recherche ni le numéro : seulement le chemin.
        format { "${it.response.status()?.value} ${it.request.httpMethod.value} ${it.request.path()}" }
    }
    install(DefaultHeaders) {
        header("X-Content-Type-Options", "nosniff")
        header("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'")
        header("Referrer-Policy", "no-referrer")
        if (services.config.production) header("Strict-Transport-Security", "max-age=31536000")
    }
    install(Compression) { gzip { matchContentType(io.ktor.http.ContentType.Application.Json) } }
    install(ContentNegotiation) { json(estateJson) }
    install(RequestBodyLimit) { bodyLimit { if (it.request.path().endsWith("/photos")) Photos.MAX_BYTES + 64 * 1024 else 256 * 1024 } }
    install(RateLimit) {
        fun by(call: ApplicationCall): Any = call.request.origin.remoteHost
        register(SIGN_IN) { rateLimiter(limit = 20, refillPeriod = 10.minutes); requestKey(::by) }
        // Un robot qui collecte les numéros s'arrête vite ; une personne qui cherche, jamais.
        register(PHONES) { rateLimiter(limit = 40, refillPeriod = 1.hours); requestKey(::by) }
        global { rateLimiter(limit = 600, refillPeriod = 1.minutes); requestKey(::by) }
    }
    install(Authentication) {
        bearer("member") {
            authenticate { credential -> services.accounts.memberOf(credential.token)?.let { Reader(it, credential.token) } }
        }
    }
    install(StatusPages) {
        suspend fun refuse(call: ApplicationCall, status: HttpStatusCode, code: String, message: String) =
            call.respond(status, RefusalBody(code, message))

        exception<Refusal> { call, refusal -> call.respond(refusal.status, RefusalBody(refusal.code, refusal.message, refusal.fields)) }
        exception<MapsUnavailable> { call, error ->
            log.warn("Carte : {}", error.message)
            refuse(call, HttpStatusCode.ServiceUnavailable, "MAPS_UNAVAILABLE", "La carte ne répond pas. Le reste marche : réessayez dans un moment.")
        }
        exception<BadRequestException> { call, _ -> refuse(call, HttpStatusCode.BadRequest, "BAD_REQUEST", "Cette demande est mal formée.") }
        exception<io.ktor.server.plugins.PayloadTooLargeException> { call, _ ->
            refuse(call, HttpStatusCode.PayloadTooLarge, "TOO_LARGE", "Ce fichier est trop lourd.")
        }
        exception<Throwable> { call, error ->
            log.error("Erreur sur ${call.request.httpMethod.value} ${call.request.path()}", error)
            refuse(call, HttpStatusCode.InternalServerError, "FAILED", "Une erreur est survenue. Réessayez dans un moment.")
        }
        status(HttpStatusCode.Unauthorized) { call, status ->
            if (call.response.headers[HttpHeaders.ContentType] == null) refuse(call, status, "SIGNED_OUT", "Connectez-vous pour continuer.")
        }
        status(HttpStatusCode.TooManyRequests) { call, status ->
            if (call.response.headers[HttpHeaders.ContentType] == null) refuse(call, status, "WAIT", "Trop de demandes. Patientez un peu.")
        }
        status(HttpStatusCode.NotFound) { call, status ->
            if (call.response.headers[HttpHeaders.ContentType] == null) refuse(call, status, "NOT_FOUND", "Cette adresse n'existe pas.")
        }
    }
    routing { estateRoutes(services) }
}

val SIGN_IN = RateLimitName("sign-in")
val PHONES = RateLimitName("phones")
