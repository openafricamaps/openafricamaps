package org.openafricamaps.estate.data

import kotlin.time.Instant
import kotlinx.serialization.Serializable

/** Les réponses du serveur d'OAM-Estate, telles qu'il les écrit. */
@Serializable
data class Point(val latitude: Double, val longitude: Double)

@Serializable
data class Card(
    val id: String,
    val number: Int,
    val status: String = "published",
    val deal: String,
    val kind: String,
    val title: String,
    val price: Long? = null,
    val previousPrice: Long? = null,
    val surface: Int? = null,
    val rooms: Int? = null,
    val bedrooms: Int? = null,
    val furnished: Boolean = false,
    val locality: String? = null,
    val area: String? = null,
    val point: Point? = null,
    val exact: Boolean = false,
    val photo: String? = null,
    val photoCount: Int = 0,
    val publishedAt: Instant? = null,
    val agency: Boolean = false,
    val favorite: Boolean = false,
    val demo: Boolean = false,
)

@Serializable
data class Photo(val id: String, val url: String, val small: String, val width: Int, val height: Int)

@Serializable
data class Owner(val id: String, val name: String, val kind: String, val since: Instant, val listings: Int)

@Serializable
data class Market(val median: Long, val count: Int, val perSquareMeter: Boolean)

/** Ce que seul l'annonceur voit de son annonce. */
@Serializable
data class Mine(
    val spot: Point? = null,
    val showPhone: Boolean = true,
    val reviewNote: String = "",
    val views: Int = 0,
    val calls: Int = 0,
    val favorites: Int = 0,
    val expiresAt: Instant? = null,
    val missing: List<String> = emptyList(),
)

@Serializable
data class Listing(
    val card: Card,
    val description: String = "",
    val advanceMonths: Int? = null,
    val depositMonths: Int? = null,
    val feeMonths: Int? = null,
    val moveIn: Long? = null,
    val bathrooms: Int? = null,
    val floor: Int? = null,
    val features: List<String> = emptyList(),
    val papers: String? = null,
    val hint: String = "",
    val landmark: String = "",
    val plusCode: String = "",
    val photos: List<Photo> = emptyList(),
    val owner: Owner,
    val hasPhone: Boolean = false,
    val market: Market? = null,
    val mine: Mine? = null,
)

@Serializable
data class Page(val listings: List<Card>, val total: Int, val next: String? = null)

@Serializable
data class Pin(val id: String, val point: Point, val exact: Boolean, val price: Long, val deal: String, val kind: String)

@Serializable
data class Pins(val pins: List<Pin>, val total: Int)

@Serializable
data class LocalityHit(val id: String, val name: String, val area: String, val count: Int, val center: Point)

/** Un quartier, un temps de trajet ou un contour dessiné. Anneaux en `[longitude, latitude]`. */
@Serializable
data class Zone(
    val id: String,
    val kind: String,
    val label: String,
    val polygons: List<List<List<List<Double>>>> = emptyList(),
    val approximate: Boolean = false,
    val center: Point? = null,
)

@Serializable
data class Around(val category: String, val count: Int, val nearest: String? = null, val meters: Int? = null)

@Serializable
data class Trip(val minutes: Int, val meters: Int, val line: List<Point>)

@Serializable
data class Me(val id: String, val phone: String, val name: String, val kind: String, val role: String, val whatsapp: Boolean, val demo: Boolean = false)

@Serializable
data class CodeSent(val phone: String, val newcomer: Boolean, val expiresInSeconds: Long, val screenCode: String? = null)

@Serializable
data class SignedIn(val token: String, val me: Me)

@Serializable
data class PhoneNumber(val number: String, val whatsapp: Boolean)

@Serializable
data class Message(
    val id: Long,
    val mine: Boolean,
    val text: String = "",
    val visitAt: Instant? = null,
    val visitAnswer: String? = null,
    val createdAt: Instant,
)

@Serializable
data class Conversation(
    val id: String,
    val listing: Card,
    val with: String,
    val withAgency: Boolean = false,
    val owner: Boolean = false,
    val last: Message? = null,
    val unread: Int = 0,
    val blocked: String? = null,
)

@Serializable
data class Thread(val conversation: Conversation, val messages: List<Message>)

/** Le formulaire entier d'une annonce : un champ absent est un champ vide. */
@Serializable
data class Draft(
    val deal: String = "rent",
    val kind: String = "apartment",
    val title: String = "",
    val description: String = "",
    val price: Long? = null,
    val advanceMonths: Int? = null,
    val depositMonths: Int? = null,
    val feeMonths: Int? = null,
    val surface: Int? = null,
    val rooms: Int? = null,
    val bedrooms: Int? = null,
    val bathrooms: Int? = null,
    val floor: Int? = null,
    val furnished: Boolean = false,
    val features: List<String> = emptyList(),
    val papers: String? = null,
    val hint: String = "",
    val spot: Point? = null,
    val exact: Boolean = false,
    val showPhone: Boolean = true,
)

fun Listing.toDraft() = Draft(
    card.deal, card.kind, card.title, description, card.price, advanceMonths, depositMonths, feeMonths, card.surface, card.rooms,
    card.bedrooms, bathrooms, floor, card.furnished, features, papers, hint, mine?.spot, card.exact, mine?.showPhone ?: true,
)

/** Un lieu à soi : le travail, l'école. Il reste sur le téléphone. */
@Serializable
data class OwnPlace(val name: String, val point: Point, val detail: String = "")

/** Ce qu'on cherche. Les valeurs nulles ne filtrent pas. */
@Serializable
data class Search(
    val deal: String = "rent",
    val kinds: Set<String> = emptySet(),
    val priceMin: Long? = null,
    val priceMax: Long? = null,
    val surfaceMin: Int? = null,
    val surfaceMax: Int? = null,
    val rooms: Int? = null,
    val furnished: Boolean = false,
    val features: Set<String> = emptySet(),
    val titled: Boolean = false,
    val owners: String? = null,
    val sort: String = "recent",
    val zone: Zone? = null,
    /** Ouest, sud, est, nord : ce que la carte montre. */
    val box: List<Double>? = null,
) {
    /** Combien de réglages retirent des annonces, sans compter louer ou acheter ni l'endroit. */
    val filters: Int
        get() = listOf(
            kinds.isNotEmpty(), priceMin != null || priceMax != null, surfaceMin != null || surfaceMax != null, rooms != null,
            furnished, features.isNotEmpty(), titled, owners != null,
        ).count { it }

    fun parameters(): List<Pair<String, String>> = buildList {
        fun put(name: String, value: Any?) {
            if (value != null) add(name to value.toString())
        }
        put("deal", deal)
        if (kinds.isNotEmpty()) put("kind", kinds.sorted().joinToString(","))
        put("priceMin", priceMin)
        put("priceMax", priceMax)
        put("surfaceMin", surfaceMin)
        put("surfaceMax", surfaceMax)
        put("rooms", rooms)
        if (furnished) put("furnished", true)
        if (features.isNotEmpty()) put("features", features.sorted().joinToString(","))
        // Un titre foncier ne se demande que pour acheter.
        if (titled && deal == "sale") put("titled", true)
        put("owners", owners)
        when (zone?.kind) {
            null -> put("box", box?.joinToString(","))
            "locality" -> put("locality", zone.id)
            else -> put("zone", zone.id)
        }
    }

    fun cleared() = Search(deal = deal, sort = sort, zone = zone, box = box)
}
