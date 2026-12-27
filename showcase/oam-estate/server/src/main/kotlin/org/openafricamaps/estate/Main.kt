package org.openafricamaps.estate

import io.ktor.server.engine.EmbeddedServer
import io.ktor.server.engine.embeddedServer
import io.ktor.server.netty.Netty
import java.sql.DriverManager
import kotlin.system.exitProcess
import kotlinx.coroutines.runBlocking
import org.openafricamaps.estate.core.Config
import org.openafricamaps.estate.core.Db
import org.openafricamaps.estate.core.Upkeep
import org.openafricamaps.estate.demo.Demo
import org.openafricamaps.estate.demo.record

/**
 * Sans argument : le serveur.
 * `demo` : remplit la base d'annonces inventées.
 * `demo --fresh` : pour les essais, vide d'abord la base, dont le nom doit finir par `_e2e`.
 * `admin <téléphone>` : fait d'un compte existant un administrateur.
 */
fun main(arguments: Array<String>) {
    System.setProperty("java.awt.headless", "true")
    val config = try {
        Config.read()
    } catch (error: IllegalStateException) {
        System.err.println(error.message)
        exitProcess(1)
    }
    if (arguments.contains("--fresh")) recreate(config)
    val db = Db(config.databaseUrl, config.databaseUser, config.databasePassword)
    db.migrate()
    val services = Services(config, db)
    when (arguments.firstOrNull()) {
        null -> server(services).start(wait = true)
        "demo" -> runBlocking { println(Demo(services).fill()) }
        // Refait demo/places.json à partir d'un serveur OpenAfricaMaps. Utile seulement pour changer la démonstration.
        "record-demo" -> runBlocking { println(record(config)) }
        "admin" -> runBlocking { println(promote(services, arguments.getOrNull(1).orEmpty())) }
        else -> {
            System.err.println("Commandes : (rien), demo, admin <téléphone>, record-demo")
            exitProcess(1)
        }
    }
    db.close()
}

/** Une base neuve pour les parcours automatiques. Le nom protège toute autre base. */
private fun recreate(config: Config) {
    val name = config.databaseUrl.substringAfterLast('/').substringBefore('?')
    if (!Regex("[a-z_]+_e2e").matches(name) || config.production) {
        System.err.println("--fresh efface tout : il n'agit que sur une base dont le nom finit par _e2e.")
        exitProcess(1)
    }
    DriverManager.getConnection(config.databaseUrl.replaceAfterLast('/', "postgres"), config.databaseUser, config.databasePassword).use { connection ->
        connection.createStatement().execute("drop database if exists $name with (force)")
        connection.createStatement().execute("create database $name")
    }
}

private fun server(services: Services): EmbeddedServer<*, *> =
    embeddedServer(Netty, port = services.config.port, host = services.config.host) {
        estate(services)
        Upkeep(services.db).start(this)
    }

private suspend fun promote(services: Services, typed: String): String {
    val phone = org.openafricamaps.estate.accounts.phoneOf(typed, services.config.dialCode)
    val done = services.db.tx { run("update members set role = 'admin' where phone = ?", phone) }
    return if (done == 1) "$phone est administrateur." else "Aucun compte avec ce numéro. Inscrivez-vous d'abord dans l'application."
}
