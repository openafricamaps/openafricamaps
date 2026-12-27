package org.openafricamaps.estate.core

import com.zaxxer.hikari.HikariConfig
import com.zaxxer.hikari.HikariDataSource
import java.sql.Connection
import java.sql.PreparedStatement
import java.sql.ResultSet
import java.time.OffsetDateTime
import java.util.UUID
import kotlin.time.Instant
import kotlin.time.toJavaInstant
import kotlin.time.toKotlinInstant
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.flywaydb.core.Flyway
import org.slf4j.LoggerFactory

/**
 * PostgreSQL sans ORM : la recherche est du PostGIS, autant l'écrire telle quelle.
 * Chaque [tx] est une transaction ; une exception l'annule.
 */
class Db(url: String, user: String, password: String, size: Int = 10) : AutoCloseable {
    private val pool = HikariDataSource(
        HikariConfig().apply {
            jdbcUrl = url
            username = user
            this.password = password
            maximumPoolSize = size
            isAutoCommit = false
            addDataSourceProperty("ApplicationName", "oam-estate")
        },
    )

    fun migrate() {
        val done = Flyway.configure().dataSource(pool).load().migrate()
        if (done.migrationsExecuted > 0) LoggerFactory.getLogger(Db::class.java).info("Migrations faites : {}", done.migrationsExecuted)
    }

    suspend fun <T> tx(block: Sql.() -> T): T = withContext(Dispatchers.IO) {
        pool.connection.use { connection ->
            try {
                Sql(connection).block().also { connection.commit() }
            } catch (error: Throwable) {
                connection.rollback()
                throw error
            }
        }
    }

    override fun close() = pool.close()
}

class Sql(private val connection: Connection) {
    fun <T> list(sql: String, vararg values: Any?, read: (Row) -> T): List<T> = prepare(sql, values).use { statement ->
        statement.executeQuery().use { rows ->
            val row = Row(rows)
            buildList { while (rows.next()) add(read(row)) }
        }
    }

    fun <T> one(sql: String, vararg values: Any?, read: (Row) -> T): T? = list(sql, *values, read = read).firstOrNull()

    /** Nombre de lignes touchées. */
    fun run(sql: String, vararg values: Any?): Int = prepare(sql, values).use { it.executeUpdate() }

    private fun prepare(sql: String, values: Array<out Any?>): PreparedStatement =
        connection.prepareStatement(sql).also { statement ->
            values.forEachIndexed { index, value ->
                when (value) {
                    is Instant -> statement.setObject(index + 1, value.toJavaInstant().atOffset(java.time.ZoneOffset.UTC))
                    is Collection<*> -> statement.setArray(index + 1, connection.createArrayOf("text", value.toTypedArray()))
                    else -> statement.setObject(index + 1, value)
                }
            }
        }
}

class Row(private val rows: ResultSet) {
    fun text(name: String): String = rows.getString(name)
    fun textOrNull(name: String): String? = rows.getString(name)
    fun id(name: String): UUID = rows.getObject(name, UUID::class.java)
    fun idOrNull(name: String): UUID? = rows.getObject(name, UUID::class.java)
    fun int(name: String): Int = rows.getInt(name)
    fun intOrNull(name: String): Int? = rows.getInt(name).takeUnless { rows.wasNull() }
    fun long(name: String): Long = rows.getLong(name)
    fun longOrNull(name: String): Long? = rows.getLong(name).takeUnless { rows.wasNull() }
    fun double(name: String): Double = rows.getDouble(name)
    fun doubleOrNull(name: String): Double? = rows.getDouble(name).takeUnless { rows.wasNull() }
    fun flag(name: String): Boolean = rows.getBoolean(name)
    fun bytes(name: String): ByteArray = rows.getBytes(name)
    fun time(name: String): Instant = timeOrNull(name)!!
    fun timeOrNull(name: String): Instant? = rows.getObject(name, OffsetDateTime::class.java)?.toInstant()?.toKotlinInstant()
    fun texts(name: String): List<String> = (rows.getArray(name)?.array as? Array<*>).orEmpty().map { it.toString() }
}
