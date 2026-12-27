package org.openafricamaps.estate.talks

import java.util.UUID
import kotlin.time.Clock
import kotlin.time.Duration.Companion.days
import kotlin.time.Duration.Companion.minutes
import kotlin.time.Instant
import kotlinx.serialization.Serializable
import org.openafricamaps.estate.accounts.Member
import org.openafricamaps.estate.core.Db
import org.openafricamaps.estate.core.Row
import org.openafricamaps.estate.core.Sql
import org.openafricamaps.estate.core.check
import org.openafricamaps.estate.core.conflict
import org.openafricamaps.estate.core.forbidden
import org.openafricamaps.estate.core.notFound
import org.openafricamaps.estate.listings.Card
import org.openafricamaps.estate.listings.Search
import org.openafricamaps.estate.listings.Search.Companion.card

@Serializable
data class Message(
    val id: Long,
    val mine: Boolean,
    val text: String,
    val visitAt: Instant? = null,
    /** `accepted`, `declined`, ou absent tant que l'autre n'a pas répondu. */
    val visitAnswer: String? = null,
    val createdAt: Instant,
)

@Serializable
data class Conversation(
    val id: String,
    val listing: Card,
    /** Le nom de l'autre personne. */
    val with: String,
    val withAgency: Boolean,
    /** Vrai si l'annonce est à moi. */
    val owner: Boolean,
    val last: Message?,
    val unread: Int,
    /** `me`, `them`, ou absent. */
    val blocked: String? = null,
)

@Serializable
data class Thread(val conversation: Conversation, val messages: List<Message>)

/** Les messages entre la personne qui cherche et l'annonceur. */
class Talks(private val db: Db, private val clock: Clock = Clock.System) {
    /** Écrire à un annonceur. Une seule conversation par annonce : la reprendre si elle existe. */
    suspend fun start(member: Member, listing: UUID, text: String): Thread {
        val clean = valid(text)
        val id = db.tx {
            val owner = one("select owner_id from listings where id = ? and status = 'published'", listing) { it.id("owner_id") } ?: notFound()
            if (owner == member.id) conflict("OWN_LISTING", "Cette annonce est à vous.")
            val today = one("select count(*) as n from conversations where seeker_id = ? and created_at > ?", member.id, clock.now() - 1.days) { it.int("n") }!!
            val known = one("select id from conversations where listing_id = ? and seeker_id = ?", listing, member.id) { it.id("id") }
            if (known == null && today >= NEW_PER_DAY) conflict("TOO_MANY", "Vous avez écrit à beaucoup d'annonceurs aujourd'hui. Reprenez demain.")
            val id = known ?: one("insert into conversations (listing_id, seeker_id) values (?, ?) returning id", listing, member.id) { it.id("id") }!!
            post(id, member, clean, null)
            id
        }
        return read(member, id, 0)
    }

    suspend fun send(member: Member, id: UUID, text: String?, visitAt: Instant?): Thread {
        val now = clock.now()
        check {
            field("visitAt", visitAt == null || visitAt > now + 15.minutes, "Choisissez une heure à venir.")
            field("visitAt", visitAt == null || visitAt < now + 60.days, "Choisissez un jour dans les deux mois.")
        }
        val clean = valid(text?.takeIf { it.isNotBlank() } ?: if (visitAt != null) "Je voudrais visiter ce bien." else "")
        db.tx { post(id, member, clean, visitAt) }
        return read(member, id, 0)
    }

    /** Répondre à une demande de visite. Seule l'autre personne le peut. */
    suspend fun answer(member: Member, message: Long, accepted: Boolean): Thread {
        val id = db.tx {
            val conversation = one("select conversation_id, author_id, visit_at, visit_answer from messages where id = ? for update", message) {
                if (it.id("author_id") == member.id) forbidden("C'est à l'autre personne de répondre.")
                if (it.timeOrNull("visit_at") == null) notFound("Cette demande n'existe pas.")
                it.id("conversation_id")
            } ?: notFound("Cette demande n'existe pas.")
            side(conversation, member)
            run("update messages set visit_answer = ? where id = ?", if (accepted) "accepted" else "declined", message)
            run("update conversations set moved_at = ? where id = ?", clock.now(), conversation)
            conversation
        }
        return read(member, id, 0)
    }

    suspend fun block(member: Member, id: UUID, blocked: Boolean): Thread {
        db.tx {
            val side = side(id, member)
            if (side.blockedBy != null && side.blockedBy != member.id) forbidden("Cette conversation a été fermée par l'autre personne.")
            run("update conversations set blocked_by = ? where id = ?", member.id.takeIf { blocked }, id)
        }
        return read(member, id, 0)
    }

    suspend fun all(member: Member): List<Conversation> = db.tx {
        val rows = list(
            """select v.*, l.owner_id from conversations v join listings l on l.id = v.listing_id
               where v.seeker_id = ? or l.owner_id = ? order by v.moved_at desc limit 200""",
            member.id, member.id,
        ) { it.id("id") }
        rows.map { conversation(member, it) }
    }

    suspend fun unread(member: Member): Int = db.tx {
        one(
            """select count(*) as n from messages g join conversations v on v.id = g.conversation_id join listings l on l.id = v.listing_id
               where (v.seeker_id = ? or l.owner_id = ?) and g.author_id <> ?
                 and g.created_at > case when v.seeker_id = ? then v.seeker_read else v.owner_read end""",
            member.id, member.id, member.id, member.id,
        ) { it.int("n") }!!
    }

    /** Lire vaut accusé de lecture. [after] : seulement les messages plus récents que celui-là. */
    suspend fun read(member: Member, id: UUID, after: Long): Thread = db.tx {
        val side = side(id, member)
        run("update conversations set ${if (side.owner) "owner_read" else "seeker_read"} = clock_timestamp() where id = ?", id)
        Thread(
            conversation(member, id),
            // Les cent derniers, dans l'ordre.
            list("select * from messages where conversation_id = ? and id > ? order by id desc limit 100", id, after) { it.message(member) }.reversed(),
        )
    }

    private class Side(val owner: Boolean, val blockedBy: UUID?)

    /** Une conversation d'autrui n'existe pas : 404, pas 403. */
    private fun Sql.side(id: UUID, member: Member): Side = one(
        "select l.owner_id, v.seeker_id, v.blocked_by from conversations v join listings l on l.id = v.listing_id where v.id = ? for update of v", id,
    ) {
        val owner = it.id("owner_id") == member.id
        if (owner || it.id("seeker_id") == member.id) Side(owner, it.idOrNull("blocked_by")) else null
    } ?: notFound("Cette conversation n'existe pas.")

    private fun Sql.post(id: UUID, member: Member, text: String, visitAt: Instant?) {
        if (side(id, member).blockedBy != null) conflict("BLOCKED", "Cette conversation est fermée.")
        run(
            "insert into messages (conversation_id, author_id, text, visit_at, created_at) values (?, ?, ?, ?, clock_timestamp())",
            id, member.id, text, visitAt,
        )
        run("update conversations set moved_at = clock_timestamp() where id = ?", id)
    }

    private fun Sql.conversation(member: Member, id: UUID): Conversation {
        class Head(val listing: UUID, val owner: Boolean, val name: String, val agency: Boolean, val blocked: UUID?)
        val head = one(
            """select v.listing_id, v.blocked_by, l.owner_id = ? as mine, other.name, other.kind
               from conversations v join listings l on l.id = v.listing_id
               join members other on other.id = case when l.owner_id = ? then v.seeker_id else l.owner_id end where v.id = ?""",
            member.id, member.id, id,
        ) {
            Head(it.id("listing_id"), it.flag("mine"), it.text("name"), it.text("kind") == "agency", it.idOrNull("blocked_by"))
        }!!
        return Conversation(
            id = id.toString(),
            listing = one("${Search.CARD} where l.id = ?", member.id, head.listing) { it.card() }!!,
            with = head.name,
            withAgency = head.agency,
            owner = head.owner,
            last = one("select * from messages where conversation_id = ? order by id desc limit 1", id) { it.message(member) },
            unread = one(
                """select count(*) as n from messages g join conversations v on v.id = g.conversation_id
                   where g.conversation_id = ? and g.author_id <> ? and g.created_at > ${if (head.owner) "v.owner_read" else "v.seeker_read"}""",
                id, member.id,
            ) { it.int("n") }!!,
            blocked = head.blocked?.let { if (it == member.id) "me" else "them" },
        )
    }

    private fun Row.message(member: Member) = Message(
        long("id"), id("author_id") == member.id, text("text"), timeOrNull("visit_at"), textOrNull("visit_answer"), time("created_at"),
    )

    private fun valid(text: String): String {
        val clean = text.trim()
        check { field("text", clean.length in 1..2000, if (clean.isEmpty()) "Écrivez votre message." else "2 000 lettres au plus.") }
        return clean
    }

    private companion object {
        const val NEW_PER_DAY = 30
    }
}
