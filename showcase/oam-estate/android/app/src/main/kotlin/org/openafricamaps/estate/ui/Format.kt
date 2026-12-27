package org.openafricamaps.estate.ui

import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import kotlin.time.Clock
import kotlin.time.Instant
import org.openafricamaps.estate.data.Around
import org.openafricamaps.estate.data.Card
import org.openafricamaps.estate.data.Listing
import org.openafricamaps.estate.data.Pin
import org.openafricamaps.estate.ui.theme.Sax

/** « 1 250 000 », avec l'espace fine des nombres français. */
fun digits(value: Long): String = value.toString().reversed().chunked(3).joinToString("\u202F").reversed()
fun francs(value: Long) = "${digits(value)} F"
fun plural(count: Int, one: String, many: String = "${one}s") = "${digits(count.toLong())} ${if (count < 2) one else many}"

val Card.priceText get() = price?.let { francs(it) + if (deal == "rent") " / mois" else "" } ?: "Prix à venir"

/** Le prix d'une épingle : « 235 k », « 12,5 M ». */
fun shortPrice(price: Long): String = when {
    price >= 100_000_000 -> "${price / 1_000_000} M"
    price >= 1_000_000 -> "${price / 1_000_000}${(price / 100_000 % 10).let { if (it == 0L) "" else ",$it" }} M"
    else -> "${price / 1_000} k"
}

val Pin.label get() = shortPrice(price)

fun meters(value: Int) = when {
    value < 1_000 -> "$value m"
    else -> "${value / 1000}${(value % 1000 / 100).let { if (it == 0 || value >= 10_000) "" else ",$it" }} km"
}

val Card.facts: String
    get() = listOfNotNull(rooms?.let { plural(it, "pièce") }, surface?.let { "${digits(it.toLong())} m²" }, locality).joinToString(", ")

private val french = Locale.FRENCH
private fun format(pattern: String, at: Instant) = SimpleDateFormat(pattern, french).format(Date(at.toEpochMilliseconds()))
fun dayText(at: Instant) = format("d MMMM yyyy", at)
fun hourText(at: Instant) = format("HH:mm", at)
fun visitText(at: Instant) = format("EEEE d MMMM 'à' H'h'mm", at)

/** L'heure pour aujourd'hui, le jour pour cette semaine, la date au-delà. */
fun whenText(at: Instant, now: Instant = Clock.System.now()): String {
    fun day(instant: Instant) = Calendar.getInstance().run { timeInMillis = instant.toEpochMilliseconds(); get(Calendar.YEAR) * 1000 + get(Calendar.DAY_OF_YEAR) }
    return when {
        day(at) == day(now) -> hourText(at)
        (now - at).inWholeDays < 6 -> format("EEEE", at)
        else -> format("d MMM", at)
    }
}

/** « 3 jours », « 5 h » : le temps depuis [at]. */
fun since(at: Instant, now: Instant = Clock.System.now()): String {
    val passed = now - at
    return when {
        passed.inWholeHours < 1 -> "moins d'une heure"
        passed.inWholeHours < 24 -> "${passed.inWholeHours} h"
        passed.inWholeDays < 60 -> plural(passed.inWholeDays.toInt(), "jour")
        else -> "${passed.inWholeDays / 30} mois"
    }
}

fun phoneText(phone: String) = Regex("""^(\+22\d)(\d{2})(\d{2})(\d{2})(\d{2})$""").replace(phone, "$1 $2 $3 $4 $5")

class Named(val key: String, val name: String, val icon: Sax)

val KINDS = listOf(
    Named("apartment", "Appartement", Sax.Building),
    Named("house", "Maison", Sax.House2),
    Named("land", "Terrain", Sax.Maximize3),
    Named("office", "Bureaux", Sax.Briefcase),
    Named("shop", "Boutique", Sax.Shop),
)
fun kind(key: String) = KINDS.first { it.key == key }

val FEATURES = listOf(
    Named("water", "Eau courante", Sax.Drop),
    Named("electricity", "Électricité", Sax.Flash1),
    Named("prepaid_meter", "Compteur à carte", Sax.Box1),
    Named("borehole", "Forage", Sax.Drop),
    Named("generator", "Groupe électrogène", Sax.Flash1),
    Named("solar", "Panneaux solaires", Sax.Sun1),
    Named("air_conditioning", "Climatisation", Sax.Wind),
    Named("internet", "Internet", Sax.Wifi),
    Named("parking", "Stationnement", Sax.Car),
    Named("courtyard", "Cour", Sax.Home2),
    Named("garden", "Jardin", Sax.Tree),
    Named("terrace", "Terrasse", Sax.Sun1),
    Named("guard", "Gardien", Sax.SecurityUser),
    Named("kitchen", "Cuisine équipée", Sax.Home2),
    Named("fenced", "Clôturé", Sax.Lock1),
    Named("paved_road", "Rue goudronnée", Sax.Routing2),
)

/** L'équipement qui a un sens pour ce type de bien. */
fun featuresOf(kind: String) = if (kind == "land") FEATURES.filter { it.key in setOf("water", "electricity", "borehole", "fenced", "paved_road") } else FEATURES

val PAPERS = linkedMapOf(
    "title_deed" to "Titre foncier",
    "occupancy_permit" to "Permis d'occuper",
    "allotment_letter" to "Lettre d'attribution",
    "none" to "Aucun papier",
)
val REASONS = linkedMapOf(
    "scam" to "C'est une arnaque",
    "taken" to "Le bien est déjà pris",
    "wrong_price" to "Le prix n'est pas le bon",
    "wrong_place" to "L'endroit n'est pas le bon",
    "stolen_photos" to "Les photos viennent d'ailleurs",
    "other" to "Autre chose",
)
val STATUS = mapOf(
    "draft" to "Brouillon", "pending" to "En relecture", "published" to "En ligne", "paused" to "En pause",
    "rejected" to "À corriger", "suspended" to "Retirée", "closed" to "Conclue", "expired" to "Expirée",
)
private val AROUND = mapOf(
    "education-ecole" to ("École" to Sax.Building4), "marche-commerce" to ("Marché" to Sax.Shop), "sante-clinique" to ("Centre de santé" to Sax.SecurityUser),
    "pharmacie" to ("Pharmacie" to Sax.AddSquare), "lieu-de-culte" to ("Lieu de culte" to Sax.Moon), "station-service" to ("Station-service" to Sax.Car),
)
val Around.name get() = AROUND[category]?.first ?: category
val Around.icon get() = AROUND[category]?.second ?: Sax.Location

/** Ce qu'il faut réunir pour entrer, ligne par ligne. */
fun Listing.moveInParts(): List<Pair<String, Long>> {
    val rent = card.price ?: return emptyList()
    fun part(months: Int?, name: String) = months?.takeIf { it > 0 }?.let { "$it mois $name" to rent * it }
    return listOfNotNull(part(advanceMonths, "d'avance"), part(depositMonths, "de caution"), part(feeMonths, "de frais d'agence"))
}
