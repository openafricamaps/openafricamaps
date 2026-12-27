package org.openafricamaps.estate.moderation

import java.util.UUID
import kotlin.time.Clock
import kotlin.time.Duration.Companion.days
import kotlin.time.Instant
import kotlinx.serialization.Serializable
import org.openafricamaps.estate.accounts.Member
import org.openafricamaps.estate.accounts.Role
import org.openafricamaps.estate.core.Config
import org.openafricamaps.estate.core.Db
import org.openafricamaps.estate.core.Sql
import org.openafricamaps.estate.core.check
import org.openafricamaps.estate.core.conflict
import org.openafricamaps.estate.core.forbidden
import org.openafricamaps.estate.core.notFound
import org.openafricamaps.estate.listings.Card
import org.openafricamaps.estate.listings.Listing
import org.openafricamaps.estate.listings.Listings
import org.openafricamaps.estate.listings.Search
import org.openafricamaps.estate.listings.Search.Companion.card
import org.openafricamaps.estate.maps.Point

@Serializable
data class Summary(
    val pending: Int,
    val oldestPending: Instant?,
    val reports: Int,
    val published: Int,
    val rent: Int,
    val sale: Int,
    val members: Int,
    val messagesThisWeek: Int,
    /** Annonces mises en ligne par jour, sur trente jours. */
    val days: List<Day>,
    val localities: List<Count>,
)

@Serializable
data class Day(val day: String, val count: Int)

@Serializable
data class Count(val name: String, val count: Int)

@Serializable
data class CardPage(val listings: List<QueueCard>, val total: Int)

@Serializable
data class QueueCard(val card: Card, val owner: String, val ownerPhone: String, val submittedAt: Instant?, val reports: Int)

/** Une annonce avec ce qu'il faut pour décider. */
@Serializable
data class Case(
    val listing: Listing,
    val spot: Point?,
    val landmark: String,
    val owner: MemberRow,
    val reviewNote: String,
    /** Mêmes type et offre à moins de cinquante mètres : souvent le même bien, publié deux fois. */
    val twins: List<Card>,
    val reports: List<Report>,
    val history: List<Entry>,
)

@Serializable
data class Report(
    val id: String, val listing: Card, val reason: String, val details: String, val by: String,
    val createdAt: Instant, val closedAt: Instant? = null, val outcome: String? = null,
)

@Serializable
data class MemberRow(
    val id: String, val name: String, val phone: String, val kind: String, val role: String, val since: Instant,
    val suspended: Boolean, val listings: Int, val reports: Int, val demo: Boolean,
)

@Serializable
data class Entry(val id: Long, val actor: String, val action: String, val target: String, val listingId: String?, val note: String, val createdAt: Instant)

/** Le travail de l'équipe : relire, retirer, suspendre. Chaque décision laisse une trace. */
class Moderation(private val db: Db, private val config: Config, private val listings: Listings, private val clock: Clock = Clock.System) {
    suspend fun summary(): Summary = db.tx {
        fun count(sql: String) = one(sql) { it.int("n") }!!
        Summary(
            pending = count("select count(*) as n from listings where status = 'pending'"),
            oldestPending = one("select min(submitted_at) as t from listings where status = 'pending'") { it.timeOrNull("t") },
            reports = count("select count(*) as n from reports where closed_at is null"),
            published = count("select count(*) as n from listings where status = 'published'"),
            rent = count("select count(*) as n from listings where status = 'published' and deal = 'rent'"),
            sale = count("select count(*) as n from listings where status = 'published' and deal = 'sale'"),
            members = count("select count(*) as n from members where deleted_at is null"),
            messagesThisWeek = count("select count(*) as n from messages where created_at > now() - interval '7 days'"),
            days = list(
                """select d::date::text as day, count(l.id) as n from generate_series(current_date - 29, current_date, '1 day') d
                   left join listings l on l.published_at >= d and l.published_at < d + interval '1 day' group by d order by d""",
            ) { Day(it.text("day"), it.int("n")) },
            localities = list(
                """select o.name, count(*) as n from listings l join localities o on o.id = l.locality_id
                   where l.status = 'published' group by o.id order by n desc, o.name limit 8""",
            ) { Count(it.text("name"), it.int("n")) },
        )
    }

    suspend fun listings(status: String?, typed: String?, page: Int): CardPage = db.tx {
        val words = typed?.trim().orEmpty()
        val where = """(? = '' or l.status = ?) and (? = '' or l.number::text = ? or unaccent(lower(l.title)) like '%' || unaccent(lower(?)) || '%'
                       or unaccent(lower(m.name)) like '%' || unaccent(lower(?)) || '%' or m.phone like '%' || ? || '%')"""
        val values = arrayOf<Any?>(status.orEmpty(), status.orEmpty(), words, words, words, words, words.filter { it.isDigit() }.ifEmpty { "~" })
        CardPage(
            list(
                """select c.*, m.name as owner_name, coalesce(m.phone, '') as owner_phone,
                          (select count(*) from reports r where r.listing_id = c.id and r.closed_at is null) as reports
                   from (${Search.CARD} where $where order by case when l.status = 'pending' then l.submitted_at end nulls last, l.updated_at desc limit $PAGE offset ?) c
                   join members m on m.id = c.owner_id order by case when c.status = 'pending' then c.submitted_at end nulls last, c.updated_at desc""",
                null, *values, page.coerceIn(0, 1000) * PAGE,
            ) { QueueCard(it.card(), it.text("owner_name"), it.text("owner_phone"), it.timeOrNull("submitted_at"), it.int("reports")) },
            one("select count(*) as n from listings l join members m on m.id = l.owner_id where $where", *values) { it.int("n") }!!,
        )
    }

    suspend fun case(id: UUID, reader: Member): Case {
        val listing = listings.read(id, reader)
        return db.tx {
            class Hidden(val spot: Point?, val landmark: String, val owner: UUID, val note: String)
            val hidden = one("select ST_Y(spot::geometry) as lat, ST_X(spot::geometry) as lng, landmark, owner_id, review_note from listings where id = ?", id) {
                Hidden(it.doubleOrNull("lat")?.let { lat -> Point(lat, it.double("lng")) }, it.text("landmark"), it.id("owner_id"), it.text("review_note"))
            }!!
            Case(
                listing = listing,
                spot = hidden.spot,
                landmark = hidden.landmark,
                owner = members("m.id = ?", 0, hidden.owner).first(),
                reviewNote = hidden.note,
                twins = list(
                    """${Search.CARD} join listings self on self.id = ? where l.id <> self.id and l.kind = self.kind and l.deal = self.deal
                       and l.status in ('published', 'pending', 'paused') and ST_DWithin(l.spot, self.spot, 50) order by l.created_at limit 5""",
                    reader.id, id,
                ) { it.card() },
                reports = reports("r.listing_id = ?", reader, id),
                history = entries("j.listing_id = ?", 0, id),
            )
        }
    }

    /** Publier, refuser ou retirer. Un refus dit toujours pourquoi : l'annonceur le lira. */
    suspend fun decide(member: Member, id: UUID, decision: String, note: String): Case {
        val clean = note.trim()
        check {
            field("decision", decision in setOf("publish", "reject", "suspend"), "Décision inconnue.")
            field("note", decision == "publish" || clean.length in 10..500, "Expliquez à l'annonceur, en 10 à 500 lettres.")
        }
        db.tx {
            val now = clock.now()
            val status = one("select status from listings where id = ? for update", id) { it.text("status") } ?: notFound()
            val allowed = when (decision) {
                "publish" -> status in setOf("pending", "suspended", "rejected")
                "reject" -> status == "pending"
                else -> status in setOf("published", "paused", "pending")
            }
            if (!allowed) conflict("STATUS", "Cette annonce a changé entre-temps. Relisez-la.")
            when (decision) {
                "publish" -> run(
                    """update listings set status = 'published', review_note = '', published_at = coalesce(published_at, ?),
                           expires_at = greatest(coalesce(expires_at, ?), ?) where id = ? and shown is not null and price is not null""",
                    now, now, now + config.listingDays.days, id,
                ).also { if (it == 0) conflict("INCOMPLETE", "Il manque le prix ou la position.") }
                "reject" -> run("update listings set status = 'rejected', review_note = ? where id = ?", clean, id)
                else -> run("update listings set status = 'suspended', review_note = ? where id = ?", clean, id)
            }
            write(member, "listing.$decision", listing = id, note = clean)
        }
        return case(id, member)
    }

    suspend fun report(member: Member, id: UUID, reason: String, details: String) = db.tx {
        check {
            field("reason", reason in REASONS, "Choisissez une raison.")
            field("details", details.trim().length <= 1000, "1 000 lettres au plus.")
        }
        one("select owner_id from listings where id = ? and status = 'published'", id) {
            if (it.id("owner_id") == member.id) conflict("OWN_LISTING", "Cette annonce est à vous.")
        } ?: notFound()
        run(
            """insert into reports (listing_id, member_id, reason, details) values (?, ?, ?, ?)
               on conflict (listing_id, member_id) do update set reason = excluded.reason, details = excluded.details,
                   created_at = now(), closed_at = null, closed_by = null, outcome = null""",
            id, member.id, reason, details.trim(),
        )
    }

    suspend fun openReports(reader: Member): List<Report> = db.tx { reports("r.closed_at is null and ?::text is null", reader, null) }

    /** Classer un signalement. Retirer l'annonce ferme aussi les autres signalements sur elle. */
    suspend fun closeReport(member: Member, id: UUID, outcome: String, note: String) {
        check { field("outcome", outcome in setOf("kept", "suspended"), "Décision inconnue.") }
        val listing = db.tx {
            one("select listing_id from reports where id = ? and closed_at is null", id) { it.id("listing_id") } ?: conflict("STATUS", "Ce signalement est déjà traité.")
        }
        if (outcome == "suspended") {
            val status = listings.read(listing, member).card.status
            if (status in setOf("published", "paused", "pending")) decide(member, listing, "suspend", note)
        }
        db.tx {
            run(
                "update reports set closed_at = now(), closed_by = ?, outcome = ? where ${if (outcome == "suspended") "listing_id" else "id"} = ? and closed_at is null",
                member.id, outcome, if (outcome == "suspended") listing else id,
            )
            write(member, "report.$outcome", listing = listing, note = note.trim())
        }
    }

    suspend fun members(typed: String?, page: Int): List<MemberRow> = db.tx {
        val words = typed?.trim().orEmpty()
        members(
            "m.deleted_at is null and (? = '' or unaccent(lower(m.name)) like '%' || unaccent(lower(?)) || '%' or m.phone like '%' || ? || '%')",
            page, words, words, words.filter { it.isDigit() }.ifEmpty { "~" },
        )
    }

    suspend fun suspend(member: Member, id: UUID, suspended: Boolean, note: String): MemberRow = db.tx {
        check { field("note", !suspended || note.trim().length in 5..500, "Notez la raison.") }
        val target = members("m.id = ?", 0, id).firstOrNull() ?: notFound("Cette personne n'existe pas.")
        if (id == member.id) conflict("SELF", "Vous ne pouvez pas vous suspendre.")
        if (target.role != "member" && member.role != Role.ADMIN) forbidden("Seul un administrateur suspend un membre de l'équipe.")
        run("update members set suspended_at = ? where id = ?", clock.now().takeIf { suspended }, id)
        if (suspended) {
            run("delete from sessions where member_id = ?", id)
            run("update listings set status = 'suspended', review_note = 'Compte suspendu.' where owner_id = ? and status in ('published', 'paused', 'pending')", id)
        }
        write(member, if (suspended) "member.suspend" else "member.restore", target = id, note = note.trim())
        members("m.id = ?", 0, id).first()
    }

    suspend fun setRole(member: Member, id: UUID, role: String): MemberRow = db.tx {
        if (member.role != Role.ADMIN) forbidden("Seul un administrateur donne un rôle.")
        check { field("role", role in setOf("member", "moderator", "admin"), "Rôle inconnu.") }
        if (id == member.id) conflict("SELF", "Demandez à un autre administrateur de changer votre rôle.")
        if (run("update members set role = ? where id = ? and deleted_at is null", role, id) == 0) notFound("Cette personne n'existe pas.")
        write(member, "member.role", target = id, note = role)
        members("m.id = ?", 0, id).first()
    }

    suspend fun journal(page: Int): List<Entry> = db.tx { entries("true", page) }

    private fun Sql.write(actor: Member, action: String, listing: UUID? = null, target: UUID? = null, note: String = "") {
        run("insert into journal (actor_id, action, listing_id, member_id, note) values (?, ?, ?, ?, ?)", actor.id, action, listing, target, note)
    }

    private fun Sql.members(where: String, page: Int, vararg values: Any?) = list(
        """select m.*, (select count(*) from listings l where l.owner_id = m.id and l.status = 'published') as published,
                  (select count(*) from reports r join listings l on l.id = r.listing_id where l.owner_id = m.id) as reports
           from members m where $where order by m.created_at desc, m.id limit $PAGE offset ?""",
        *values, page.coerceIn(0, 1000) * PAGE,
    ) {
        MemberRow(
            it.id("id").toString(), it.text("name"), it.textOrNull("phone").orEmpty(), it.text("kind"), it.text("role"), it.time("created_at"),
            it.timeOrNull("suspended_at") != null, it.int("published"), it.int("reports"), it.flag("is_demo"),
        )
    }

    private fun Sql.reports(where: String, reader: Member, value: Any?): List<Report> {
        class Head(val id: String, val listing: UUID, val reason: String, val details: String, val by: String, val at: Instant, val closed: Instant?, val outcome: String?)
        return list("select r.*, m.name from reports r join members m on m.id = r.member_id where $where order by r.created_at limit 100", value) {
            Head(it.id("id").toString(), it.id("listing_id"), it.text("reason"), it.text("details"), it.text("name"), it.time("created_at"), it.timeOrNull("closed_at"), it.textOrNull("outcome"))
        }.map { head ->
            Report(head.id, one("${Search.CARD} where l.id = ?", reader.id, head.listing) { it.card() }!!, head.reason, head.details, head.by, head.at, head.closed, head.outcome)
        }
    }

    private fun Sql.entries(where: String, page: Int, vararg values: Any?) = list(
        """select j.*, coalesce(a.name, 'Compte effacé') as actor, coalesce('Annonce ' || l.number, m.name, '') as target
           from journal j left join members a on a.id = j.actor_id left join listings l on l.id = j.listing_id left join members m on m.id = j.member_id
           where $where order by j.id desc limit $PAGE offset ?""",
        *values, page.coerceIn(0, 1000) * PAGE,
    ) { Entry(it.long("id"), it.text("actor"), it.text("action"), it.text("target"), it.idOrNull("listing_id")?.toString(), it.text("note"), it.time("created_at")) }

    companion object {
        const val PAGE = 30
        private val REASONS = setOf("scam", "taken", "wrong_price", "wrong_place", "stolen_photos", "other")
    }
}
