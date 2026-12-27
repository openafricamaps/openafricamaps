package org.openafricamaps.estate.accounts

import io.ktor.http.HttpStatusCode
import java.io.IOException
import java.security.MessageDigest
import java.util.UUID
import kotlin.time.Clock
import kotlin.time.Duration.Companion.days
import kotlin.time.Duration.Companion.hours
import kotlin.time.Duration.Companion.minutes
import kotlin.time.Duration.Companion.seconds
import kotlin.time.Instant
import kotlinx.serialization.Serializable
import org.openafricamaps.estate.core.Config
import org.openafricamaps.estate.core.Db
import org.openafricamaps.estate.core.Refusal
import org.openafricamaps.estate.core.Row
import org.openafricamaps.estate.core.Sql
import org.openafricamaps.estate.core.check
import org.openafricamaps.estate.core.hmac
import org.openafricamaps.estate.core.randomCode
import org.openafricamaps.estate.core.randomToken
import org.openafricamaps.estate.core.sha256
import org.slf4j.LoggerFactory

enum class Role { MEMBER, MODERATOR, ADMIN }

/** La personne derrière une demande. */
class Member(
    val id: UUID,
    val phone: String,
    val name: String,
    val kind: String,
    val role: Role,
    val whatsapp: Boolean,
    val demo: Boolean,
    val since: Instant,
) {
    val moderates: Boolean get() = role != Role.MEMBER
}

@Serializable
data class Me(
    val id: String,
    val phone: String,
    val name: String,
    val kind: String,
    val role: String,
    val whatsapp: Boolean,
    val demo: Boolean,
)

@Serializable
data class CodeSent(
    val phone: String,
    /** Vrai pour un numéro sans compte : il faudra un nom. */
    val newcomer: Boolean,
    val expiresInSeconds: Long,
    /** Le code lui-même, seulement quand aucun SMS n'est envoyé (SMS_MODE=screen). */
    val screenCode: String? = null,
)

@Serializable
data class SignedIn(val token: String, val me: Me)

/** Compte = numéro de téléphone. Un code par SMS remplace le mot de passe. */
class Accounts(private val db: Db, private val config: Config, private val sms: SmsSender?, private val clock: Clock = Clock.System) {
    private val log = LoggerFactory.getLogger(Accounts::class.java)

    suspend fun sendCode(typed: String): CodeSent {
        val phone = phoneOf(typed, config.dialCode)
        check { field("phone", phone != null, "Ce numéro n'est pas complet.") }
        checkNotNull(phone)
        val now = clock.now()
        val code = randomCode()
        val newcomer = db.tx {
            val last = one("select sent_at, sent_today from login_codes where phone = ? for update", phone) {
                it.time("sent_at") to it.int("sent_today")
            }
            val sameDay = last != null && now - last.first < 24.hours
            if (last != null && now - last.first < WAIT) {
                val left = (WAIT - (now - last.first)).inWholeSeconds + 1
                throw Refusal(HttpStatusCode.TooManyRequests, "WAIT", "Un code vient de partir. Attendez $left secondes.")
            }
            if (sameDay && last.second >= PER_DAY) {
                throw Refusal(HttpStatusCode.TooManyRequests, "WAIT", "Trop de codes demandés. Réessayez demain.")
            }
            run(
                """insert into login_codes (phone, code_hash, sent_at, sent_today, expires_at) values (?, ?, ?, ?, ?)
                   on conflict (phone) do update set code_hash = excluded.code_hash, tries = 0, sent_at = excluded.sent_at,
                       sent_today = excluded.sent_today, expires_at = excluded.expires_at""",
                phone, hash(phone, code), now, if (sameDay) last.second + 1 else 1, now + LIFE,
            )
            one("select 1 from members where phone = ?", phone) { true } == null
        }
        if (sms != null) {
            try {
                sms.send(phone, "$code est votre code OAM Estate. Ne le donnez à personne.")
            } catch (error: IOException) {
                log.error("SMS non envoyé", error)
                db.tx { run("delete from login_codes where phone = ?", phone) }
                throw Refusal(HttpStatusCode.BadGateway, "SMS_FAILED", "Le SMS n'est pas parti. Réessayez dans un moment.")
            }
        }
        return CodeSent(phone, newcomer, LIFE.inWholeSeconds, code.takeIf { sms == null })
    }

    suspend fun signIn(typed: String, code: String, name: String?, kind: String?, device: String): SignedIn {
        val phone = phoneOf(typed, config.dialCode).orEmpty()
        val now = clock.now()
        val good = db.tx {
            val sent = one("select code_hash, tries, expires_at from login_codes where phone = ? for update", phone) {
                Triple(it.bytes("code_hash"), it.int("tries"), it.time("expires_at"))
            }
            val open = sent != null && sent.second < TRIES && sent.third > now
            val same = open && MessageDigest.isEqual(sent.first, hash(phone, code.trim()))
            // L'essai compte même quand la suite échoue : il est écrit dans sa propre transaction.
            if (!same) run("update login_codes set tries = tries + 1 where phone = ?", phone)
            same
        }
        if (!good) throw Refusal(HttpStatusCode.Unauthorized, "WRONG_CODE", "Ce code est faux ou n'est plus valable.")

        val token = randomToken()
        return db.tx {
            val known = member(phone)
            val id = when {
                known == null -> {
                    val clean = name?.trim().orEmpty()
                    check {
                        field("name", clean.length in 2..60, "Écrivez votre nom, ou celui de votre agence.")
                        field("kind", kind in setOf(null, "person", "agency"), "Choix inconnu.")
                    }
                    one("insert into members (phone, name, kind) values (?, ?, ?) returning id", phone, clean, kind ?: "person") { it.id("id") }!!
                }
                known.suspended -> throw Refusal(
                    HttpStatusCode.Forbidden, "SUSPENDED", "Ce compte est suspendu. Écrivez à l'équipe si c'est une erreur.",
                )
                else -> known.member.id
            }
            run("delete from login_codes where phone = ?", phone)
            run(
                "insert into sessions (token_hash, member_id, device, used_at, expires_at) values (?, ?, ?, ?, ?)",
                sha256(token), id, device.take(80), now, now + SESSION,
            )
            SignedIn(token, member(phone)!!.member.toMe())
        }
    }

    /** La personne d'un jeton, ou null. La session se prolonge tant qu'elle sert. */
    suspend fun memberOf(token: String): Member? = db.tx {
        val now = clock.now()
        val found = one(
            """select m.*, s.used_at from sessions s join members m on m.id = s.member_id
               where s.token_hash = ? and s.expires_at > ? and m.suspended_at is null and m.deleted_at is null""",
            sha256(token), now,
        ) { it.member() to it.time("used_at") }
        if (found != null && now - found.second > 1.hours) {
            run("update sessions set used_at = ?, expires_at = ? where token_hash = ?", now, now + SESSION, sha256(token))
        }
        found?.first
    }

    suspend fun signOut(token: String) {
        db.tx { run("delete from sessions where token_hash = ?", sha256(token)) }
    }

    suspend fun update(member: Member, name: String?, kind: String?, whatsapp: Boolean?): Me {
        check {
            field("name", name == null || name.trim().length in 2..60, "Le nom fait de 2 à 60 lettres.")
            field("kind", kind in setOf(null, "person", "agency"), "Choix inconnu.")
        }
        return db.tx {
            one(
                """update members set name = coalesce(?, name), kind = coalesce(?, kind), whatsapp = coalesce(?, whatsapp)
                   where id = ? returning *""",
                name?.trim(), kind, whatsapp, member.id,
            ) { it.member().toMe() }!!
        }
    }

    /**
     * Efface une personne. Ses annonces et ses conversations partent ; la ligne reste, vide,
     * pour que le journal de modération garde un sens. Rend les photos à effacer du disque.
     */
    suspend fun delete(member: Member): List<String> = db.tx {
        if (member.role == Role.ADMIN && one("select count(*) as n from members where role = 'admin' and deleted_at is null and id <> ?", member.id) { it.int("n") } == 0) {
            throw Refusal(HttpStatusCode.Conflict, "LAST_ADMIN", "Nommez un autre administrateur avant d'effacer ce compte.")
        }
        val photos = list("select p.key from photos p join listings l on l.id = p.listing_id where l.owner_id = ?", member.id) { it.text("key") }
        run("delete from listings where owner_id = ?", member.id)
        run("delete from conversations where seeker_id = ?", member.id)
        run("delete from favorites where member_id = ?", member.id)
        run("delete from reports where member_id = ?", member.id)
        run("delete from sessions where member_id = ?", member.id)
        run("update members set phone = null, name = 'Compte effacé', role = 'member', whatsapp = false, deleted_at = now() where id = ?", member.id)
        photos
    }

    private class Known(val member: Member, val suspended: Boolean)

    private fun Sql.member(phone: String): Known? =
        one("select * from members where phone = ?", phone) { Known(it.member(), it.timeOrNull("suspended_at") != null) }

    /** Le code est court : sans le secret, son empreinte se retrouverait en une seconde. */
    private fun hash(phone: String, code: String) = hmac(config.secret, "code|$phone|$code")

    companion object {
        private val WAIT = 45.seconds
        private val LIFE = 10.minutes
        private val SESSION = 60.days
        private const val TRIES = 5
        private const val PER_DAY = 8

        fun Row.member() = Member(
            id = id("id"),
            phone = textOrNull("phone").orEmpty(),
            name = text("name"),
            kind = text("kind"),
            role = Role.valueOf(text("role").uppercase()),
            whatsapp = flag("whatsapp"),
            demo = flag("is_demo"),
            since = time("created_at"),
        )

        fun Member.toMe() = Me(id.toString(), phone, name, kind, role.name.lowercase(), whatsapp, demo)
    }
}
