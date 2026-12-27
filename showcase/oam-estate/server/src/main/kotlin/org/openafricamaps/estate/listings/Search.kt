package org.openafricamaps.estate.listings

import io.ktor.http.HttpStatusCode
import java.util.Base64
import java.util.UUID
import kotlin.time.Instant
import kotlinx.serialization.Serializable
import org.openafricamaps.estate.core.Db
import org.openafricamaps.estate.core.Refusal
import org.openafricamaps.estate.core.Row
import org.openafricamaps.estate.core.check
import org.openafricamaps.estate.maps.Point

enum class Sort(val column: String, val direction: String) {
    RECENT("l.published_at", "desc"),
    CHEAP("l.price", "asc"),
    DEAR("l.price", "desc"),
}

/** Une recherche. Les limites en mètres et en francs sont comprises. */
class Query(
    val deal: String? = null,
    val kinds: List<String> = emptyList(),
    val priceMin: Long? = null,
    val priceMax: Long? = null,
    val surfaceMin: Int? = null,
    val surfaceMax: Int? = null,
    val rooms: Int? = null,
    val furnished: Boolean? = null,
    val features: List<String> = emptyList(),
    val titled: Boolean = false,
    val owners: String? = null,
    val number: Int? = null,
    val locality: String? = null,
    val zone: String? = null,
    /** Ouest, sud, est, nord. */
    val box: List<Double>? = null,
)

@Serializable
data class Page(val listings: List<Card>, val total: Int, val next: String? = null)

/** Une annonce réduite à ce que la carte montre. */
@Serializable
data class Pin(val id: String, val point: Point, val exact: Boolean, val price: Long, val deal: String, val kind: String)

@Serializable
data class Pins(val pins: List<Pin>, val total: Int)

class Search(private val db: Db) {
    suspend fun page(query: Query, sort: Sort, cursor: String?, size: Int, reader: UUID?): Page {
        val (where, values) = conditions(query)
        val after = cursor?.let { decode(it, sort) }
        return db.tx {
            val sign = if (sort.direction == "desc") "<" else ">"
            val more = if (after == null) "" else " and (${sort.column}, l.id) $sign (?, ?)"
            val found = list(
                "$CARD where $where$more order by ${sort.column} ${sort.direction}, l.id ${sort.direction} limit ?",
                reader, *values.toTypedArray(), *after?.toList().orEmpty().toTypedArray(), size + 1,
            ) { Triple(it.card(), it.timeOrNull("published_at"), it.longOrNull("price")) }
            val total = one("select count(*) as n from listings l where $where", *values.toTypedArray()) { it.int("n") }!!
            val shown = found.take(size)
            Page(
                shown.map { it.first },
                total,
                if (found.size <= size) null else shown.last().let { encode(if (sort == Sort.RECENT) it.second.toString() else it.third.toString(), it.first.id) },
            )
        }
    }

    /** Les plus récentes d'abord : au-delà de [MAX_PINS], l'écran propose de zoomer. */
    suspend fun pins(query: Query): Pins {
        val (where, values) = conditions(query)
        return db.tx {
            val pins = list(
                """select l.id, l.price, l.deal, l.kind, l.exact, ST_Y(l.shown::geometry) as lat, ST_X(l.shown::geometry) as lng
                   from listings l where $where order by l.published_at desc limit $MAX_PINS""",
                *values.toTypedArray(),
            ) { Pin(it.id("id").toString(), Point(it.double("lat"), it.double("lng")), it.flag("exact"), it.long("price"), it.text("deal"), it.text("kind")) }
            Pins(pins, if (pins.size < MAX_PINS) pins.size else one("select count(*) as n from listings l where $where", *values.toTypedArray()) { it.int("n") }!!)
        }
    }

    private suspend fun conditions(query: Query): Pair<String, List<Any?>> {
        check {
            field("deal", query.deal in setOf(null, "rent", "sale"), "Location ou vente.")
            field("kind", query.kinds.all { it in KINDS }, "Type de bien inconnu.")
            field("features", query.features.all { it in FEATURES }, "Équipement inconnu.")
            field("box", query.box == null || (query.box.size == 4 && query.box[1] <= query.box[3] && query.box.all { it in -180.0..180.0 }), "Cadre de carte invalide.")
        }
        val parts = mutableListOf("l.status = 'published'")
        val values = mutableListOf<Any?>()
        fun add(sql: String, vararg value: Any?) {
            parts += sql
            values.addAll(value)
        }
        query.deal?.let { add("l.deal = ?", it) }
        if (query.kinds.isNotEmpty()) add("l.kind = any(?)", query.kinds)
        query.priceMin?.let { add("l.price >= ?", it) }
        query.priceMax?.let { add("l.price <= ?", it) }
        query.surfaceMin?.let { add("l.surface >= ?", it) }
        query.surfaceMax?.let { add("l.surface <= ?", it) }
        query.rooms?.let { add("l.rooms >= ?", it) }
        query.furnished?.let { add("l.furnished = ?", it) }
        if (query.features.isNotEmpty()) add("l.features @> ?", query.features)
        if (query.titled) parts += "l.papers = 'title_deed'"
        query.owners?.let { add("exists (select 1 from members m where m.id = l.owner_id and m.kind = ?)", it) }
        query.number?.let { add("l.number = ?", it) }
        query.locality?.let { add("l.locality_id = ?", it) }
        query.zone?.let { id ->
            db.tx { one("select 1 from zones where id = ?", id) { true } }
                ?: throw Refusal(HttpStatusCode.Gone, "ZONE_GONE", "Cette zone a expiré. Tracez-la à nouveau.")
            // La sous-requête donne une constante : l'index sur `shown` sert.
            add("ST_Intersects(l.shown, (select area from zones where id = ?))", id)
        }
        query.box?.let { (west, south, east, north) ->
            add("l.shown::geometry && ST_MakeEnvelope(?, ?, ?, ?, 4326)", west, south, east, north)
        }
        return parts.joinToString(" and ") to values
    }

    companion object {
        const val MAX_PINS = 250

        /** Le premier `?` est la personne qui lit, pour savoir ses favoris. */
        const val CARD = """
            select l.*, o.name as locality_name, o.area as area_name, m.kind as owner_kind, m.is_demo as owner_demo,
                   ST_Y(l.shown::geometry) as lat, ST_X(l.shown::geometry) as lng,
                   (select p.key from photos p where p.listing_id = l.id order by p.position limit 1) as photo,
                   (select count(*) from photos p where p.listing_id = l.id) as photo_count,
                   exists (select 1 from favorites f where f.listing_id = l.id and f.member_id = ?) as favorite
            from listings l join members m on m.id = l.owner_id left join localities o on o.id = l.locality_id"""

        fun Row.card(): Card {
            val latitude = doubleOrNull("lat")
            return Card(
                id = id("id").toString(),
                number = int("number"),
                status = text("status"),
                deal = text("deal"),
                kind = text("kind"),
                title = text("title"),
                price = longOrNull("price"),
                previousPrice = longOrNull("previous_price"),
                surface = intOrNull("surface"),
                rooms = intOrNull("rooms"),
                bedrooms = intOrNull("bedrooms"),
                furnished = flag("furnished"),
                locality = textOrNull("locality_name"),
                area = textOrNull("area_name"),
                point = latitude?.let { Point(it, double("lng")) },
                exact = flag("exact"),
                photo = textOrNull("photo")?.let { "/photos/$it-s.jpg" },
                photoCount = int("photo_count"),
                publishedAt = timeOrNull("published_at"),
                agency = text("owner_kind") == "agency",
                favorite = flag("favorite"),
                demo = flag("is_demo"),
            )
        }

        private fun encode(value: String, id: String) =
            Base64.getUrlEncoder().withoutPadding().encodeToString("$value|$id".toByteArray())

        private fun decode(cursor: String, sort: Sort): Pair<Any, UUID> = try {
            val (value, id) = String(Base64.getUrlDecoder().decode(cursor)).split('|')
            (if (sort == Sort.RECENT) Instant.parse(value) else value.toLong()) to UUID.fromString(id)
        } catch (_: IllegalArgumentException) {
            throw Refusal(HttpStatusCode.UnprocessableEntity, "BAD_CURSOR", "Cette page n'existe plus. Relancez la recherche.")
        }
    }
}
