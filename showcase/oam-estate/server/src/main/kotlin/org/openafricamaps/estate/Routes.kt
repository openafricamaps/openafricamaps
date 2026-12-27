package org.openafricamaps.estate

import io.ktor.http.CacheControl
import io.ktor.http.ContentType
import io.ktor.http.HttpStatusCode
import io.ktor.http.content.CachingOptions
import io.ktor.server.http.content.LocalFileContent
import io.ktor.http.content.PartData
import io.ktor.http.content.caching
import io.ktor.http.content.forEachPart
import io.ktor.server.application.ApplicationCall
import io.ktor.server.auth.authenticate
import io.ktor.server.auth.principal
import io.ktor.server.plugins.ratelimit.rateLimit
import io.ktor.server.request.header
import io.ktor.server.request.receive
import io.ktor.server.request.receiveMultipart
import io.ktor.server.response.respond
import io.ktor.server.response.respondText
import io.ktor.server.routing.Route
import io.ktor.server.routing.RoutingContext
import io.ktor.server.routing.delete
import io.ktor.server.routing.get
import io.ktor.server.routing.patch
import io.ktor.server.routing.post
import io.ktor.server.routing.put
import io.ktor.server.routing.route
import io.ktor.utils.io.readBuffer
import kotlin.time.Instant
import kotlinx.io.readByteArray
import kotlinx.serialization.Serializable
import org.openafricamaps.estate.accounts.Accounts.Companion.toMe
import org.openafricamaps.estate.accounts.Member
import org.openafricamaps.estate.core.Refusal
import org.openafricamaps.estate.core.check
import org.openafricamaps.estate.core.forbidden
import org.openafricamaps.estate.core.idOf
import org.openafricamaps.estate.core.notFound
import org.openafricamaps.estate.listings.Draft
import org.openafricamaps.estate.listings.Photos
import org.openafricamaps.estate.listings.Query
import org.openafricamaps.estate.listings.Sort
import org.openafricamaps.estate.maps.Maps
import org.openafricamaps.estate.maps.Point

@Serializable data class CodeRequest(val phone: String)
@Serializable data class SignInRequest(val phone: String, val code: String, val name: String? = null, val kind: String? = null)
@Serializable data class ProfileRequest(val name: String? = null, val kind: String? = null, val whatsapp: Boolean? = null)
@Serializable data class TravelRequest(val from: Point, val minutes: Int, val mode: String = "motorcycle", val name: String = "")
@Serializable data class TripRequest(val from: Point, val mode: String = "motorcycle")
@Serializable data class DrawnRequest(val points: List<Point>)
@Serializable data class PhotosOrder(val photos: List<String>)
@Serializable data class ReportRequest(val reason: String, val details: String = "")
@Serializable data class MessageRequest(val text: String? = null, val visitAt: Instant? = null)
@Serializable data class AnswerRequest(val accepted: Boolean)
@Serializable data class BlockRequest(val blocked: Boolean)
@Serializable data class DecisionRequest(val decision: String, val note: String = "")
@Serializable data class OutcomeRequest(val outcome: String, val note: String = "")
@Serializable data class SuspendRequest(val suspended: Boolean, val note: String = "")
@Serializable data class RoleRequest(val role: String)
@Serializable data class PhoneBody(val number: String, val whatsapp: Boolean)
@Serializable data class UnreadBody(val unread: Int)

private fun RoutingContext.memberOrNull(): Member? = call.principal<Reader>()?.member

private fun RoutingContext.member(): Member =
    memberOrNull() ?: throw Refusal(HttpStatusCode.Unauthorized, "SIGNED_OUT", "Connectez-vous pour continuer.")

private fun RoutingContext.moderator(): Member =
    member().also { if (!it.moderates) forbidden("Cette page est réservée à l'équipe.") }

private fun RoutingContext.id(name: String = "id") = idOf(call.parameters[name])

fun Route.estateRoutes(services: Services) {
    get("/health") {
        services.db.tx { one("select 1") { true } }
        call.respondText("ok")
    }

    get("/photos/{name}") {
        val file = services.photos.file(call.parameters["name"].orEmpty()) ?: return@get call.respond(HttpStatusCode.NotFound)
        // Le nom change avec l'image : le téléphone peut la garder un an.
        call.respond(
            LocalFileContent(file, ContentType.Image.JPEG).apply {
                caching = CachingOptions(CacheControl.MaxAge(31_536_000, visibility = CacheControl.Visibility.Public))
            },
        )
    }

    route("/v1") {
        rateLimit(SIGN_IN) {
            post("/sign-in/code") { call.respond(services.accounts.sendCode(call.receive<CodeRequest>().phone)) }
            post("/sign-in") {
                val asked = call.receive<SignInRequest>()
                call.respond(services.accounts.signIn(asked.phone, asked.code, asked.name, asked.kind, call.request.header("User-Agent").orEmpty()))
            }
        }

        // Chercher et lire se font sans compte. Avec un jeton, on sait en plus les favoris.
        authenticate("member", optional = true) { reading(services) }
        authenticate("member") {
            account(services)
            owning(services)
            talking(services)
            route("/moderation") { moderating(services) }
        }
    }
}

private fun Route.reading(services: Services) {
    get("/listings") {
        val sort = when (call.parameters["sort"]) {
            null, "recent" -> Sort.RECENT
            "cheap" -> Sort.CHEAP
            "dear" -> Sort.DEAR
            else -> throw Refusal(HttpStatusCode.UnprocessableEntity, "INVALID", "Tri inconnu.")
        }
        call.respond(services.search.page(call.query(), sort, call.parameters["cursor"], call.number("size")?.coerceIn(1, 50) ?: 20, memberOrNull()?.id))
    }
    get("/listings/pins") { call.respond(services.search.pins(call.query())) }
    get("/listings/{id}") { call.respond(services.listings.open(id(), memberOrNull())) }
    get("/listings/{id}/around") {
        val point = services.listings.read(id(), memberOrNull()).card.point ?: return@get call.respond(emptyList<String>())
        call.respond(services.places.around(point))
    }
    post("/listings/{id}/trip") {
        val asked = call.receive<TripRequest>()
        val to = services.listings.read(id(), memberOrNull()).card.point ?: notFound()
        call.respond(services.places.trip(asked.from, to, modeOf(asked.mode)))
    }
    get("/localities") { call.respond(services.places.localities(call.parameters["q"], call.parameters["deal"])) }
    get("/localities/{id}") { call.respond(services.places.locality(call.parameters["id"].orEmpty())) }
    post("/zones/travel") {
        val asked = call.receive<TravelRequest>()
        call.respond(services.places.travel(asked.from, asked.minutes, modeOf(asked.mode), asked.name))
    }
    post("/zones/drawn") { call.respond(services.places.drawn(call.receive<DrawnRequest>().points)) }
    get("/zones/{id}") {
        call.respond(services.places.saved(call.parameters["id"].orEmpty()) ?: throw Refusal(HttpStatusCode.Gone, "ZONE_GONE", "Cette zone a expiré."))
    }
}

private fun Route.account(services: Services) {
    get("/me") { call.respond(member().toMe()) }
    patch("/me") {
        val asked = call.receive<ProfileRequest>()
        call.respond(services.accounts.update(member(), asked.name, asked.kind, asked.whatsapp))
    }
    delete("/me") {
        services.photos.delete(services.accounts.delete(member()))
        call.respond(HttpStatusCode.NoContent)
    }
    post("/sign-out") {
        services.accounts.signOut(call.principal<Reader>()!!.token)
        call.respond(HttpStatusCode.NoContent)
    }
    get("/favorites") { call.respond(services.listings.favorites(member())) }
    put("/favorites/{id}") {
        services.listings.favorite(member(), id(), true)
        call.respond(HttpStatusCode.NoContent)
    }
    delete("/favorites/{id}") {
        services.listings.favorite(member(), id(), false)
        call.respond(HttpStatusCode.NoContent)
    }
}

private fun Route.owning(services: Services) {
    val listings = services.listings
    get("/my/listings") { call.respond(listings.mine(member())) }
    post("/my/listings") { call.respond(HttpStatusCode.Created, listings.create(member(), call.receive<Draft>())) }
    route("/my/listings/{id}") {
        put { call.respond(listings.edit(member(), id(), call.receive<Draft>())) }
        delete {
            listings.delete(member(), id())
            call.respond(HttpStatusCode.NoContent)
        }
        post("/submit") { call.respond(listings.submit(member(), id())) }
        post("/pause") { call.respond(listings.pause(member(), id())) }
        post("/resume") { call.respond(listings.resume(member(), id())) }
        post("/close") { call.respond(listings.close(member(), id())) }
        post("/renew") { call.respond(listings.renew(member(), id())) }
        post("/photos") {
            var bytes: ByteArray? = null
            call.receiveMultipart(formFieldLimit = Photos.MAX_BYTES).forEachPart { part ->
                if (part is PartData.FileItem && bytes == null) bytes = part.provider().readBuffer().readByteArray()
                part.release()
            }
            check { field("photo", bytes != null, "La photo n'est pas arrivée.") }
            call.respond(HttpStatusCode.Created, listings.addPhoto(member(), id(), bytes!!))
        }
        put("/photos") { call.respond(listings.sortPhotos(member(), id(), call.receive<PhotosOrder>().photos)) }
        delete("/photos/{photo}") { call.respond(listings.removePhoto(member(), id(), id("photo"))) }
    }
}

private fun Route.talking(services: Services) {
    rateLimit(PHONES) {
        post("/listings/{id}/phone") {
            member()
            call.respond(services.listings.phone(id()).let { PhoneBody(it.number, it.whatsapp) })
        }
    }
    post("/listings/{id}/messages") { call.respond(HttpStatusCode.Created, services.talks.start(member(), id(), call.receive<MessageRequest>().text.orEmpty())) }
    post("/listings/{id}/reports") {
        val asked = call.receive<ReportRequest>()
        services.moderation.report(member(), id(), asked.reason, asked.details)
        call.respond(HttpStatusCode.NoContent)
    }
    get("/conversations") { call.respond(services.talks.all(member())) }
    get("/conversations/unread") { call.respond(UnreadBody(services.talks.unread(member()))) }
    get("/conversations/{id}") { call.respond(services.talks.read(member(), id(), call.parameters["after"]?.toLongOrNull() ?: 0)) }
    post("/conversations/{id}/messages") {
        val asked = call.receive<MessageRequest>()
        call.respond(HttpStatusCode.Created, services.talks.send(member(), id(), asked.text, asked.visitAt))
    }
    post("/conversations/{id}/block") { call.respond(services.talks.block(member(), id(), call.receive<BlockRequest>().blocked)) }
    post("/visits/{message}/answer") {
        val message = call.parameters["message"]?.toLongOrNull() ?: throw Refusal(HttpStatusCode.NotFound, "NOT_FOUND", "Cette demande n'existe pas.")
        call.respond(services.talks.answer(member(), message, call.receive<AnswerRequest>().accepted))
    }
}

private fun Route.moderating(services: Services) {
    val moderation = services.moderation
    get("/summary") { moderator(); call.respond(moderation.summary()) }
    get("/listings") { moderator(); call.respond(moderation.listings(call.parameters["status"], call.parameters["q"], call.number("page") ?: 0)) }
    get("/listings/{id}") { call.respond(moderation.case(id(), moderator())) }
    post("/listings/{id}/decision") {
        val asked = call.receive<DecisionRequest>()
        call.respond(moderation.decide(moderator(), id(), asked.decision, asked.note))
    }
    get("/reports") { call.respond(moderation.openReports(moderator())) }
    post("/reports/{id}/close") {
        val asked = call.receive<OutcomeRequest>()
        moderation.closeReport(moderator(), id(), asked.outcome, asked.note)
        call.respond(HttpStatusCode.NoContent)
    }
    get("/members") { moderator(); call.respond(moderation.members(call.parameters["q"], call.number("page") ?: 0)) }
    post("/members/{id}/suspend") {
        val asked = call.receive<SuspendRequest>()
        call.respond(moderation.suspend(moderator(), id(), asked.suspended, asked.note))
    }
    post("/members/{id}/role") { call.respond(moderation.setRole(moderator(), id(), call.receive<RoleRequest>().role)) }
    get("/journal") { moderator(); call.respond(moderation.journal(call.number("page") ?: 0)) }
}

private fun ApplicationCall.number(name: String): Int? = parameters[name]?.let {
    it.toIntOrNull() ?: throw Refusal(HttpStatusCode.UnprocessableEntity, "INVALID", "« $name » doit être un nombre.")
}

private fun ApplicationCall.many(name: String) = parameters[name]?.split(',')?.filter { it.isNotBlank() }.orEmpty()

private fun modeOf(name: String): Maps.Mode = Maps.Mode.entries.find { it.name.lowercase() == name }
    ?: throw Refusal(HttpStatusCode.UnprocessableEntity, "INVALID", "À moto ou en voiture.", mapOf("mode" to "À moto ou en voiture."))

private fun ApplicationCall.query() = Query(
    deal = parameters["deal"],
    kinds = many("kind"),
    priceMin = parameters["priceMin"]?.toLongOrNull(),
    priceMax = parameters["priceMax"]?.toLongOrNull(),
    surfaceMin = number("surfaceMin"),
    surfaceMax = number("surfaceMax"),
    rooms = number("rooms"),
    furnished = parameters["furnished"]?.toBooleanStrictOrNull(),
    features = many("features"),
    titled = parameters["titled"] == "true",
    owners = parameters["owners"],
    number = number("number"),
    locality = parameters["locality"],
    zone = parameters["zone"],
    box = parameters["box"]?.split(',')?.map { it.toDoubleOrNull() ?: Double.NaN },
)
