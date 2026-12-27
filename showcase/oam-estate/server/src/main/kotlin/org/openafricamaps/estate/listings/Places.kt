package org.openafricamaps.estate.listings

import io.ktor.http.HttpStatusCode
import java.util.UUID
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin
import kotlin.time.Clock
import kotlin.time.Duration.Companion.days
import kotlinx.serialization.Serializable
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.Json
import org.openafricamaps.estate.core.Db
import org.openafricamaps.estate.core.Refusal
import org.openafricamaps.estate.core.Sql
import org.openafricamaps.estate.core.check
import org.openafricamaps.estate.core.hmac
import org.openafricamaps.estate.core.notFound
import org.openafricamaps.estate.core.randomToken
import org.openafricamaps.estate.core.sha256
import org.openafricamaps.estate.maps.Around
import org.openafricamaps.estate.maps.Maps
import org.openafricamaps.estate.maps.MapsUnavailable
import org.openafricamaps.estate.maps.Point
import org.openafricamaps.estate.maps.Shape
import org.openafricamaps.estate.maps.Spot
import org.openafricamaps.estate.maps.Trip
import org.openafricamaps.estate.maps.plain

/** Une surface à dessiner et où chercher. */
@Serializable
data class Zone(
    val id: String,
    /** `locality`, `travel` ou `drawn`. */
    val kind: String,
    val label: String,
    /** Anneaux en `[longitude, latitude]`, comme un MultiPolygon GeoJSON. Vide si le contour est inconnu. */
    val polygons: List<List<List<List<Double>>>>,
    /** Le contour est une estimation, pas une limite officielle. */
    val approximate: Boolean,
    val center: Point? = null,
)

@Serializable
data class LocalityHit(val id: String, val name: String, val area: String, val count: Int, val center: Point)

/**
 * La position qui sort du serveur. Le décalage vient d'un secret et de l'annonce : il ne change
 * pas d'une demande à l'autre, et regarder l'annonce cent fois n'apprend rien de plus.
 */
fun shownPoint(secret: String, listing: UUID, spot: Point, exact: Boolean): Point {
    if (exact) return spot
    val seed = hmac(secret, "spot|$listing")
    fun part(at: Int) = ((seed[at].toInt() and 0xFF) * 256 + (seed[at + 1].toInt() and 0xFF)) / 65535.0
    val meters = 120 + part(0) * 180
    val angle = part(2) * 2 * PI
    val latitude = spot.latitude + meters * cos(angle) / 111_195
    return Point(latitude, spot.longitude + meters * sin(angle) / (111_195 * cos(spot.latitude * PI / 180)))
}

/** Quartiers, zones et alentours : ce que la carte apporte à la recherche. */
class Places(private val db: Db, private val maps: Maps, private val clock: Clock = Clock.System) {
    suspend fun describe(point: Point): Spot {
        check { field("spot", point.isValid, "Cette position n'existe pas.") }
        return maps.describe(point)
    }

    /** Note le quartier d'une annonce, pour pouvoir y chercher. */
    fun Sql.keep(spot: Spot, at: Point) {
        if (spot.localityId == null || spot.locality == null) return
        run(
            """insert into localities (id, name, area, country, center) values (?, ?, ?, ?, ST_MakePoint(?, ?)::geography)
               on conflict (id) do update set name = excluded.name, area = excluded.area""",
            spot.localityId, spot.locality, spot.area, spot.country, at.longitude, at.latitude,
        )
    }

    /** Les quartiers où il y a des annonces. Sans texte : les plus fournis. */
    suspend fun localities(typed: String?, deal: String?): List<LocalityHit> {
        val words = plain(typed.orEmpty())
        return db.tx {
            list(
                """select o.id, o.name, o.area, count(*) as n, avg(ST_Y(l.shown::geometry)) as lat, avg(ST_X(l.shown::geometry)) as lng
                   from localities o join listings l on l.locality_id = o.id and l.status = 'published'
                   where (? = '' or l.deal = ?) and (? = '' or unaccent(lower(o.name)) like '%' || ? || '%')
                   group by o.id order by (unaccent(lower(o.name)) like ? || '%') desc, n desc, o.name limit 40""",
                deal.orEmpty(), deal.orEmpty(), words, words, words,
            ) { LocalityHit(it.text("id"), it.text("name"), it.text("area"), it.int("n"), Point(it.double("lat"), it.double("lng"))) }
        }
    }

    /** Un quartier et son contour, demandé une seule fois à OpenAfricaMaps. */
    suspend fun locality(id: String): Zone {
        class Known(val name: String, val country: String, val asked: Boolean)
        val known = db.tx {
            one("select name, country, asked_at from localities where id = ?", id) {
                Known(it.text("name"), it.text("country"), it.timeOrNull("asked_at") != null)
            }
        } ?: notFound("Ce quartier n'est pas connu.")
        if (!known.asked) {
            try {
                val shape = maps.boundary(id, known.name, known.country)
                db.tx {
                    run(
                        "update localities set boundary = ST_Multi(ST_GeomFromText(?, 4326))::geography, approximate = ?, asked_at = ? where id = ?",
                        shape?.let(::wkt), shape?.approximate ?: false, clock.now(), id,
                    )
                }
            } catch (_: MapsUnavailable) {
                // Le quartier se cherche sans son contour. On redemandera la prochaine fois.
            }
        }
        return db.tx {
            one(
                """select id, 'locality' as kind, name as label, ST_AsGeoJSON(boundary, 6) as area, approximate,
                          ST_Y(center::geometry) as lat, ST_X(center::geometry) as lng from localities where id = ?""",
                id,
            ) { zone(it.text("id"), it.text("kind"), it.text("label"), it.textOrNull("area"), it.flag("approximate"), Point(it.double("lat"), it.double("lng"))) }
        }!!
    }

    /** Ce qu'on atteint depuis un lieu : le travail, l'école, la famille. */
    suspend fun travel(from: Point, minutes: Int, mode: Maps.Mode, name: String): Zone {
        check {
            field("from", from.isValid, "Cette position n'existe pas.")
            field("minutes", minutes in 5..60, "De 5 à 60 minutes.")
        }
        val label = "$minutes min ${if (mode == Maps.Mode.MOTORCYCLE) "à moto" else "en voiture"} de ${name.trim().take(60).ifEmpty { "ce point" }}"
        // Le même endroit, à dix mètres près, donne la même zone : un seul calcul.
        val key = "%.4f|%.4f|%d|%s|%s".format(java.util.Locale.ROOT, from.latitude, from.longitude, minutes, mode, label)
        val id = sha256(key).take(12).joinToString("") { "%02x".format(it) }
        saved(id)?.let { return it.copy(center = from) }
        val shape = maps.reach(from, minutes, mode)
            ?: throw Refusal(HttpStatusCode.UnprocessableEntity, "UNREACHABLE", "Aucune route connue ne part de ce point.")
        db.tx {
            run(
                "insert into zones (id, kind, label, area) values (?, 'travel', ?, ST_MakeValid(ST_GeomFromText(?, 4326))::geography) on conflict (id) do nothing",
                id, label, wkt(shape),
            )
        }
        return saved(id)!!.copy(center = from, approximate = shape.approximate)
    }

    /** Un contour dessiné au doigt. PostGIS répare celui qui se croise. */
    suspend fun drawn(points: List<Point>): Zone {
        check {
            field("points", points.size in 3..500, "Faites le tour de la zone avec le doigt.")
            field("points", points.all { it.isValid }, "Cette zone sort de la carte.")
        }
        val id = randomToken(12)
        db.tx {
            run(
                "insert into zones (id, kind, label, area) values (?, 'drawn', 'Ma zone', ST_CollectionExtract(ST_MakeValid(ST_GeomFromText(?, 4326)), 3)::geography)",
                id, wkt(Shape(listOf(listOf(points)), false)),
            )
            val area = one("select ST_Area(area) as m from zones where id = ?", id) { it.double("m") }!!
            check {
                field("points", area > 5_000, "Cette zone est trop petite.")
                field("points", area < 20_000_000_000, "Cette zone est trop grande.")
            }
        }
        return saved(id)!!
    }

    suspend fun saved(id: String): Zone? = db.tx {
        one("select id, kind, label, ST_AsGeoJSON(ST_Multi(area::geometry), 6) as area from zones where id = ?", id) {
            zone(it.text("id"), it.text("kind"), it.text("label"), it.text("area"), false, null)
        }
    }

    /** Écoles, marchés, soins : gardés un mois pour un carré d'environ cent mètres. */
    suspend fun around(point: Point): List<Around> {
        val cell = "%.3f,%.3f".format(java.util.Locale.ROOT, point.latitude, point.longitude)
        val kept = db.tx {
            one("select found from surroundings where cell = ? and asked_at > ?", cell, clock.now() - 30.days) { it.text("found") }
        }
        if (kept != null) return Json.decodeFromString(AROUND, kept)
        val found = maps.around(point)
        db.tx {
            run(
                """insert into surroundings (cell, found, asked_at) values (?, ?::jsonb, ?)
                   on conflict (cell) do update set found = excluded.found, asked_at = excluded.asked_at""",
                cell, Json.encodeToString(AROUND, found), clock.now(),
            )
        }
        return found
    }

    /** Le départ est souvent la maison ou le travail de la personne : il ne se garde pas. */
    suspend fun trip(from: Point, to: Point, mode: Maps.Mode): Trip {
        check { field("from", from.isValid, "Ce départ n'existe pas.") }
        return maps.trip(from, to, mode) ?: throw Refusal(HttpStatusCode.UnprocessableEntity, "UNREACHABLE", "Aucune route connue ne relie ces deux endroits.")
    }

    companion object {
        private val AROUND = ListSerializer(Around.serializer())

        @Serializable
        private class GeoJson(val type: String, val coordinates: List<List<List<List<Double>>>>)

        private val json = Json { ignoreUnknownKeys = true }

        private fun zone(id: String, kind: String, label: String, area: String?, approximate: Boolean, center: Point?) =
            Zone(id, kind, label, area?.let { json.decodeFromString<GeoJson>(it).coordinates }.orEmpty(), approximate, center)

        internal fun wkt(shape: Shape): String = shape.polygons.joinToString(",", "MULTIPOLYGON(", ")") { rings ->
            rings.joinToString(",", "(", ")") { ring ->
                val closed = if (ring.first() == ring.last()) ring else ring + ring.first()
                closed.joinToString(",", "(", ")") { "${it.longitude} ${it.latitude}" }
            }
        }
    }
}
