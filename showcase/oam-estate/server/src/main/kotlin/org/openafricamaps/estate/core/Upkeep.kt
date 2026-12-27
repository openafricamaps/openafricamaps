package org.openafricamaps.estate.core

import kotlin.time.Duration.Companion.minutes
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import org.slf4j.LoggerFactory

/** Le ménage : annonces expirées, codes et zones périmés. Sans danger à plusieurs serveurs. */
class Upkeep(private val db: Db) {
    private val log = LoggerFactory.getLogger(Upkeep::class.java)

    fun start(scope: CoroutineScope) = scope.launch {
        while (isActive) {
            try {
                once()
            } catch (error: java.sql.SQLException) {
                log.error("Ménage impossible, nouvel essai dans dix minutes", error)
            }
            delay(10.minutes)
        }
    }

    suspend fun once() = db.tx {
        // Un seul serveur à la fois ; les autres passent leur tour.
        if (one("select pg_try_advisory_xact_lock(4500)") { it.flag("pg_try_advisory_xact_lock") } != true) return@tx
        run("update listings set status = 'expired' where status in ('published', 'paused') and expires_at < now()")
        run("update listings set previous_price = null, price_changed_at = null where price_changed_at < now() - interval '30 days'")
        run("delete from login_codes where sent_at < now() - interval '1 day'")
        run("delete from sessions where expires_at < now()")
        run("delete from zones where created_at < now() - interval '30 days'")
        run("delete from surroundings where asked_at < now() - interval '90 days'")
    }
}
