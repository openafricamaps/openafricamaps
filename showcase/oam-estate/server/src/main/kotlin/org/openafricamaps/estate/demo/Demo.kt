package org.openafricamaps.estate.demo

import java.util.UUID
import kotlin.random.Random
import kotlin.time.Clock
import kotlin.time.Duration.Companion.days
import kotlin.time.Duration.Companion.hours
import kotlin.time.Duration.Companion.minutes
import kotlin.time.Instant
import kotlinx.serialization.json.Json
import org.openafricamaps.estate.Services
import org.openafricamaps.estate.accounts.Accounts.Companion.member
import org.openafricamaps.estate.accounts.Member
import org.openafricamaps.estate.listings.Draft

/**
 * Des annonces, des personnes et des messages inventés, à de vrais endroits de Bamako.
 * Les numéros commencent par 00 : aucun abonné malien n'en a de pareils.
 */
class Demo(private val base: Services) {
    private val places = Json.decodeFromString<DemoPlaces>(checkNotNull(javaClass.getResource("/demo/places.json")).readText())

    // Le même code que l'application, avec la carte enregistrée.
    private val services = Services(base.config, base.db, RecordedMaps(places), sms = null)
    private val random = Random(1960)
    private val now = Clock.System.now()

    suspend fun fill(): String {
        if (base.config.production && System.getenv("ALLOW_DEMO") != "true") {
            return "Refusé en production. ALLOW_DEMO=true pour vraiment mélanger des annonces inventées aux vraies."
        }
        val already = base.db.tx { one("select count(*) as n from members where is_demo") { it.int("n") }!! }
        if (already > 0) return "La démonstration est déjà là."

        val people = PEOPLE.map { person(it) }
        val owners = people.filter { it.name in OWNERS }
        val seeker = people.first { it.name == SEEKER }
        val moderator = people.first { it.name == "Équipe de relecture" }

        val published = mutableListOf<Pair<UUID, Member>>()
        places.spots.forEachIndexed { index, spot ->
            val owner = owners[index % owners.size]
            val id = listing(owner, spot, index)
            when (index) {
                in WAITING -> services.listings.submit(owner, id)
                11 -> {
                    services.listings.submit(owner, id)
                    services.moderation.decide(moderator, id, "reject", "Le prix et la surface ne vont pas ensemble. Vérifiez-les, puis renvoyez l'annonce.")
                }
                17 -> Unit // Un brouillon.
                else -> {
                    publish(id, now - random.nextInt(2, 38).days - random.nextInt(0, 23).hours)
                    published += id to owner
                }
            }
        }
        services.listings.pause(published[7].second, published[7].first)
        services.listings.close(published[9].second, published[9].first)
        // Trois baisses de prix.
        listOf(1, 13, 27).forEach { at ->
            val (id, owner) = published[at]
            base.db.tx { run("update listings set previous_price = price * 115 / 100 / 5000 * 5000, price_changed_at = ? where id = ? and owner_id = ?", now - 4.days, id, owner.id) }
        }
        talks(published, seeker)
        base.db.tx {
            // Des vues plausibles, pour que « Mes annonces » ne soit pas vide.
            run("update listings set views = 12 + (number * 37) % 260, calls = (number * 7) % 14 where is_demo and status <> 'draft'")
        }
        // Les contours, demandés une fois pour toutes.
        places.boundaries.forEach { services.places.locality(it.id) }
        return """
            ${places.spots.size} annonces et ${people.size} personnes inventées.
            Pour se connecter : ${seeker.phone} (cherche), ${owners.first().phone} (annonceur), ${moderator.phone} (relecture), ${people.last().phone} (administration).
        """.trimIndent()
    }

    private class Person(val phone: String, val name: String, val kind: String = "person", val role: String = "member")

    private suspend fun person(person: Person): Member = base.db.tx {
        one(
            "insert into members (phone, name, kind, role, whatsapp, is_demo, created_at) values (?, ?, ?, ?, ?, true, ?) returning *",
            person.phone, person.name, person.kind, person.role, person.kind == "agency", now - random.nextInt(60, 700).days,
        ) { it.member() }!!
    }

    private suspend fun publish(id: UUID, at: Instant) = base.db.tx {
        run("update listings set status = 'published', created_at = ?, submitted_at = ?, published_at = ?, expires_at = ? where id = ?", at, at, at, now + random.nextInt(8, 55).days, id)
    }

    private suspend fun listing(owner: Member, place: DemoSpot, index: Int): UUID {
        val quarter = place.spot.locality!!
        val tier = TIERS[quarter] ?: 1
        // Assez d'appartements à louer dans un même quartier pour qu'un prix médian ait un sens.
        val offer = if (quarter == "Badalabougou" && index % 9 < 6) "rent" to "apartment" else OFFERS[(index * 5 + 3) % OFFERS.size]
        val (deal, kind) = offer
        val rooms = when (kind) {
            "apartment" -> 1 + index % 4
            "house" -> 3 + index % 5
            "office" -> 2 + index % 4
            else -> null
        }
        val floors = if (kind == "house") index % 2 else 3 + index % 3
        val surface = when (kind) {
            "apartment" -> 28 + rooms!! * 21 + random.nextInt(12)
            "house" -> listOf(200, 250, 300, 400, 500)[index % 5]
            "land" -> listOf(200, 250, 300, 400, 600)[index % 5]
            "office" -> 40 + rooms!! * 24
            else -> 18 + random.nextInt(40)
        }
        val price = when {
            deal == "rent" && kind == "apartment" -> rooms!! * (32_000L + tier * tier * 8_000) + random.nextInt(4) * 10_000
            deal == "rent" && kind == "house" -> rooms!! * (38_000L + tier * tier * 14_000) + random.nextInt(4) * 15_000
            deal == "rent" && kind == "office" -> surface * (2_500L + tier * 1_100)
            deal == "rent" -> surface * (2_200L + tier * 900)
            kind == "land" -> surface * LAND[tier]
            kind == "house" -> surface * LAND[tier] + (rooms ?: 4) * 7_500_000L
            else -> surface * (LAND[tier] + 290_000L)
        } / 5_000 * 5_000
        val rent = deal == "rent"
        // Trois annonces qui méritent un second regard, pour que la relecture ait du travail.
        val asked = if (index == 5) 90_000L else price
        val slipped = if (index == 22) " Appelez directement au 00 00 00 12." else ""
        val furnished = kind == "apartment" && index % 7 == 2
        val draft = Draft(
            deal = deal,
            kind = kind,
            title = title(kind, rooms, quarter, furnished),
            description = description(kind, rooms, furnished, index, rent) + slipped,
            price = asked,
            advanceMonths = if (rent) 1 else null,
            depositMonths = if (rent) 2 + index % 2 else null,
            feeMonths = if (rent) (if (owner.kind == "agency") 1 else 0) else null,
            surface = surface,
            rooms = rooms,
            bedrooms = if (kind == "apartment" || kind == "house") (rooms!! - 1).coerceAtLeast(1) else null,
            bathrooms = if (kind == "land") null else 1 + (rooms ?: 1) / 3,
            floor = if (kind == "apartment") index % 4 else null,
            furnished = furnished,
            features = FEATURES.getValue(kind).filterIndexed { at, _ -> (index + at * 3) % 5 != 0 },
            papers = if (rent) null else listOf("title_deed", "occupancy_permit", "title_deed", "allotment_letter")[index % 4],
            hint = HINTS[index % HINTS.size],
            spot = place.point,
            exact = index % 3 == 0,
            showPhone = index % 6 != 0,
        )
        val id = UUID.fromString(services.listings.create(owner, draft).card.id)
        val pictures = Pictures(index * 3 + 1)
        services.listings.addPhoto(owner, id, pictures.facade(kind, floors))
        val inside = when (kind) {
            "land" -> emptyList()
            "shop", "office" -> listOf(0) // Pas de lit au travail.
            else -> listOf(index % 2, index % 2 + 1)
        }
        inside.forEach { services.listings.addPhoto(owner, id, pictures.room(it)) }
        return id
    }

    private suspend fun talks(published: List<Pair<UUID, Member>>, seeker: Member) {
        val (first, owner) = published[0]
        val thread = services.talks.start(seeker, first, "Bonjour, le bien est-il toujours libre ?")
        val id = UUID.fromString(thread.conversation.id)
        services.talks.send(owner, id, "Bonjour. Oui, il est libre tout de suite. Vous pouvez passer le voir.", null)
        services.talks.send(seeker, id, "Je peux venir samedi matin.", now + 3.days - (now.epochSeconds % 86_400).let { kotlin.time.Duration.parse("${it}s") } + 10.hours)
        val (second, _) = published[2]
        services.talks.start(seeker, second, "Bonsoir. L'eau est-elle comprise dans le loyer ?")
        services.listings.favorite(seeker, first, true)
        services.listings.favorite(seeker, published[6].first, true)
        services.listings.favorite(seeker, published[9].first, false)
        val rented = published.filter { (id, _) -> base.db.tx { one("select deal from listings where id = ?", id) { it.text("deal") } } == "rent" }.map { it.first }
        services.moderation.report(seeker, rented[12], "taken", "Je suis passée hier : c'est déjà loué depuis un mois.")
        services.moderation.report(seeker, rented[20], "wrong_price", "Au téléphone, le prix demandé n'est pas celui de l'annonce.")
        base.db.tx { run("update messages set created_at = created_at - ?::interval", "${40.minutes.inWholeSeconds} seconds") }
    }

    private fun title(kind: String, rooms: Int?, quarter: String, furnished: Boolean): String {
        val what = when (kind) {
            "apartment" -> if (rooms == 1) "Studio" else "Appartement $rooms pièces"
            "house" -> if (rooms!! > 5) "Villa $rooms pièces" else "Maison $rooms pièces avec cour"
            "land" -> "Terrain à bâtir"
            "office" -> "Bureaux, $rooms pièces"
            else -> "Boutique sur rue"
        }
        return "$what${if (furnished) " meublé" else ""} à $quarter"
    }

    private fun description(kind: String, rooms: Int?, furnished: Boolean, index: Int, rent: Boolean): String {
        val opening = when (kind) {
            "apartment" -> "${if (rooms == 1) "Une pièce claire avec coin cuisine" else "Salon ouvert, ${rooms!! - 1} chambre${if (rooms > 2) "s" else ""} avec placards"} et cuisine fermée. L'immeuble est calme, la cage d'escalier est nettoyée deux fois par semaine."
            "house" -> "Grand salon, $rooms pièces en tout, cour carrelée où l'on gare deux voitures. Le manguier donne de l'ombre tout l'après-midi."
            "land" -> "Parcelle bornée, plane, sur une rue praticable en saison des pluies. Le voisinage est déjà construit."
            "office" -> "Plateau refait l'an dernier : peinture, prises réseau, coin accueil. Les clients se garent devant."
            else -> "Rideau métallique, arrière-boutique et compteur à part. La rue est passante du matin au soir."
        }
        val middle = when (index % 4) {
            0 -> "Le compteur électrique est à carte, à votre nom."
            1 -> "L'eau arrive avec une bonne pression, même en avril."
            2 -> "Le goudron est à deux minutes à pied."
            else -> "Les Sotrama passent au bout de la rue."
        }
        val end = when {
            furnished -> "Loué avec les meubles, le réfrigérateur et la climatisation."
            rent -> "Libre tout de suite. Visite sur rendez-vous, y compris le dimanche."
            else -> "Les papiers se consultent chez le notaire. Prix à discuter sur place."
        }
        return "$opening $middle $end"
    }

    private companion object {
        const val SEEKER = "Awa Coulibaly"
        val PEOPLE = listOf(
            Person("+22300000001", SEEKER),
            Person("+22300000010", "Moussa Diarra"),
            Person("+22300000011", "Djoliba Immobilier", "agency"),
            Person("+22300000012", "Fatoumata Traoré"),
            Person("+22300000013", "Sigui Habitat", "agency"),
            Person("+22300000014", "Seydou Keïta"),
            Person("+22300000015", "Kadiatou Sangaré"),
            Person("+22300000090", "Équipe de relecture", role = "moderator"),
            Person("+22300000099", "Administration", role = "admin"),
        )
        val OWNERS = PEOPLE.map { it.name }.subList(1, 7)
        val WAITING = setOf(5, 22, 38, 51)
        val TIERS = mapOf(
            "Badalabougou" to 3, "ACI 2000" to 3, "Hippodrome I" to 3, "Hamdallaye" to 2, "Kalaban Coura Aci" to 2,
            "Baco-Djicoroni ACI" to 2, "Faladie Sema" to 2, "Niaréla" to 2, "Korofina" to 2, "Quartier Mali" to 2,
        )

        /** Francs par mètre carré, selon le quartier. */
        val LAND = longArrayOf(0, 45_000, 115_000, 270_000)
        val OFFERS = listOf(
            "rent" to "apartment", "sale" to "land", "rent" to "house", "rent" to "shop", "sale" to "house",
            "rent" to "apartment", "rent" to "office", "sale" to "land", "rent" to "apartment", "sale" to "apartment", "rent" to "house",
        )
        val FEATURES = mapOf(
            "apartment" to listOf("water", "electricity", "prepaid_meter", "air_conditioning", "kitchen", "terrace", "guard", "internet", "parking"),
            "house" to listOf("water", "electricity", "courtyard", "parking", "garden", "borehole", "generator", "fenced", "kitchen", "solar"),
            "land" to listOf("paved_road", "electricity", "water", "fenced"),
            "office" to listOf("water", "electricity", "air_conditioning", "internet", "generator", "parking", "guard"),
            "shop" to listOf("electricity", "prepaid_meter", "paved_road", "guard"),
        )
        val HINTS = listOf(
            "Portail vert, deuxième à droite après la pharmacie.", "En face de la mosquée, demandez le gardien.",
            "Au-dessus de la boutique d'angle.", "Rue calme derrière l'école.", "Près du château d'eau, mur blanc.",
        )
    }
}
