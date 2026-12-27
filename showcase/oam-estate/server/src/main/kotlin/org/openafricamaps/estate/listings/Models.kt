package org.openafricamaps.estate.listings

import kotlin.time.Instant
import kotlinx.serialization.Serializable
import org.openafricamaps.estate.maps.Point

val DEALS = setOf("rent", "sale")
val KINDS = setOf("apartment", "house", "land", "office", "shop")
val PAPERS = setOf("title_deed", "occupancy_permit", "allotment_letter", "none")

/** Ce qu'un bien peut avoir. L'application en a le nom français et l'icône. */
val FEATURES = setOf(
    "water", "electricity", "prepaid_meter", "borehole", "generator", "solar", "air_conditioning", "internet",
    "parking", "courtyard", "garden", "terrace", "guard", "kitchen", "fenced", "paved_road",
)

@Serializable
data class Photo(val id: String, val url: String, val small: String, val width: Int, val height: Int)

/** Une ligne de la liste. */
@Serializable
data class Card(
    val id: String,
    val number: Int,
    val status: String,
    val deal: String,
    val kind: String,
    val title: String,
    val price: Long?,
    /** L'ancien prix, s'il a baissé depuis moins de trente jours. */
    val previousPrice: Long? = null,
    val surface: Int? = null,
    val rooms: Int? = null,
    val bedrooms: Int? = null,
    val furnished: Boolean,
    val locality: String?,
    val area: String?,
    val point: Point?,
    /** Faux : le bien est dans un cercle de [APPROXIMATE_METERS] autour de [point]. */
    val exact: Boolean,
    val photo: String? = null,
    val photoCount: Int,
    val publishedAt: Instant? = null,
    val agency: Boolean,
    val favorite: Boolean,
    val demo: Boolean,
)

@Serializable
data class Listing(
    val card: Card,
    val description: String,
    val advanceMonths: Int?,
    val depositMonths: Int?,
    val feeMonths: Int?,
    /** Ce qu'il faut réunir pour entrer, en francs. */
    val moveIn: Long?,
    val bathrooms: Int?,
    val floor: Int?,
    val features: List<String>,
    val papers: String?,
    val hint: String,
    val landmark: String,
    val plusCode: String,
    val photos: List<Photo>,
    val owner: Owner,
    val hasPhone: Boolean,
    val market: Market? = null,
    val mine: Mine? = null,
)

@Serializable
data class Owner(val id: String, val name: String, val kind: String, val since: Instant, val listings: Int)

/** Ce que seul l'annonceur voit. */
@Serializable
data class Mine(
    val spot: Point?,
    val showPhone: Boolean,
    val reviewNote: String,
    val views: Int,
    val calls: Int,
    val favorites: Int,
    val expiresAt: Instant?,
    /** Ce qui manque avant d'envoyer l'annonce. */
    val missing: List<String>,
)

/** Le formulaire entier d'une annonce : un champ absent est un champ vide. */
@Serializable
data class Draft(
    val deal: String,
    val kind: String,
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

/** Le prix habituel du quartier, pour comparer. Au mètre carré pour un terrain. */
@Serializable
data class Market(val median: Long, val count: Int, val perSquareMeter: Boolean)

/** Rayon du cercle montré quand la position est approximative. */
const val APPROXIMATE_METERS = 350
