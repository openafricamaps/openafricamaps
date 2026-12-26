package io.github.openafricamaps.android

import androidx.sqlite.SQLiteConnection
import androidx.sqlite.SQLiteStatement
import androidx.sqlite.driver.bundled.BundledSQLiteDriver
import androidx.sqlite.driver.bundled.SQLITE_OPEN_READONLY
import io.github.openafricamaps.GeoPoint
import io.github.openafricamaps.OfflinePack
import io.github.openafricamaps.distanceMeters
import java.io.File
import kotlin.math.PI
import kotlin.math.cos
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject

/**
 * An area on the device: its map, and the search of its localities, streets
 * and places. Routes are not included.
 *
 * The `suspend` methods can be called from the main thread.
 */
public class OfflineArea internal constructor(
    public val pack: OfflinePack,
    private val folder: File,
    private val fonts: File,
) : AutoCloseable {
    private val lock = Any()
    private var database: SQLiteConnection? = null
    private val searchFile = File(folder, "search.sqlite")

    /** Whether [remote], from `offlinePacks()`, is newer than this one. */
    public fun isOlderThan(remote: OfflinePack): Boolean = remote.createdAt > pack.createdAt

    public operator fun contains(point: GeoPoint): Boolean = point in pack.bbox

    /**
     * For `OamMap(style = …)`.
     *
     * @throws IllegalStateException when [theme] is not one of those downloaded.
     */
    public suspend fun style(theme: OamMapTheme = OamMapTheme.LIGHT): String = withContext(Dispatchers.IO) {
        val file = File(folder, "style-${theme.styleId}.json")
        check(file.exists()) { "The theme \"${theme.styleId}\" was not downloaded." }
        offlineStyle(json.parseToJsonElement(file.readText()).jsonObject, theme)
    }

    /** Built here rather than at download: the folder of an app may move. */
    private fun offlineStyle(style: JsonObject, theme: OamMapTheme): String {
        // The pack holds the basemap; the administrative boundaries stay online.
        val basemap = style.getValue("sources").jsonObject.getValue("basemap").jsonObject - "tiles"
        val local = buildMap {
            put("glyphs", JsonPrimitive("${fileUrl(fonts)}/{fontstack}/{range}.pbf"))
            if ("sprite" in style) put("sprite", JsonPrimitive(fileUrl(File(folder, "sprite-${theme.styleId}"))))
            val source = basemap + mapOf(
                "url" to JsonPrimitive("pmtiles://${fileUrl(File(folder, "map.pmtiles"))}"),
                "maxzoom" to JsonPrimitive(pack.maxzoom),
            )
            put("sources", JsonObject(mapOf("basemap" to JsonObject(source))))
            put(
                "layers",
                JsonArray(
                    style.getValue("layers").jsonArray.filter { layer ->
                        layer.jsonObject.text("source").let { it == null || it == "basemap" }
                    },
                ),
            )
        }
        return JsonObject(style + local).toString()
    }

    /**
     * Localities, streets and places by name. Accents do not matter and the
     * last word may be unfinished. [near] puts the closest first among equals
     * and fills [OfflineResult.distanceMeters].
     *
     * @throws IllegalStateException when the pack has no search database.
     */
    public suspend fun search(text: String, near: GeoPoint? = null, limit: Int = 20): List<OfflineResult> {
        val words = text.split(spaces).filter(letters::containsMatchIn).map { "\"${it.replace("\"", "\"\"")}\"" }
        if (words.isEmpty()) return emptyList()
        val from = near ?: pack.bbox.center
        return select(SEARCH, near) {
            bindDouble(1, from.latitude)
            bindDouble(2, from.longitude)
            bindDouble(3, cos(from.latitude * PI / 180))
            bindText(4, words.joinToString(" ") + "*")
            bindLong(5, limit.toLong())
        }
    }

    /**
     * Places around [point], closest first. [category] is a slug of
     * `OamClient.categories()`, e.g. `pharmacie`.
     *
     * @throws IllegalStateException when the pack has no search database.
     */
    public suspend fun nearby(
        point: GeoPoint,
        category: String? = null,
        radiusMeters: Int = 2000,
        limit: Int = 20,
    ): List<OfflineResult> {
        val cosine = cos(point.latitude * PI / 180)
        val dLat = radiusMeters / METERS_PER_DEGREE
        return select(NEARBY, point) {
            bindDouble(1, point.latitude)
            bindDouble(2, point.longitude)
            bindDouble(3, cosine)
            bindDouble(4, dLat)
            bindDouble(5, dLat / cosine)
            if (category == null) bindNull(6) else bindText(6, category)
            bindLong(7, limit.toLong())
        }
    }

    /** For the `fallback` of [OamSearchField]; empty when the pack has no search database. */
    public suspend fun suggest(text: String, near: GeoPoint? = null): List<OamSuggestion> =
        if (pack.search == null) {
            emptyList()
        } else {
            search(text, near, limit = 8).map { OamSuggestion(it.name, it.point, it.id, it.area) }
        }

    /** Frees the search database; the next search opens it again. */
    override fun close() {
        synchronized(lock) {
            database?.close()
            database = null
        }
    }

    private suspend fun select(sql: String, from: GeoPoint?, bind: SQLiteStatement.() -> Unit): List<OfflineResult> =
        withContext(Dispatchers.IO) {
            synchronized(lock) {
                open().prepare(sql).use { rows ->
                    rows.bind()
                    val columns = rows.getColumnNames().withIndex().associate { (index, name) -> name to index }
                    buildList { while (rows.step()) add(rows.toResult(columns, from)) }
                }
            }
        }

    private fun open(): SQLiteConnection {
        database?.let { return it }
        check(searchFile.exists()) { "The pack \"${pack.id}\" has no search database." }
        val opened = BundledSQLiteDriver().open(searchFile.path, SQLITE_OPEN_READONLY)
        val version = opened.prepare("PRAGMA user_version").use { if (it.step()) it.getLong(0) else 0 }
        if (version != SCHEMA_VERSION) {
            opened.close()
            throw UnsupportedOperationException("This pack needs another version of the SDK.")
        }
        database = opened
        return opened
    }
}

/** A locality, a street or a place of an offline pack. */
public data class OfflineResult(
    /** Same id as in the API. */
    val id: String,
    /** `locality`, `street` or `place`. */
    val kind: String,
    val name: String,
    /** Kind of locality, class of street or category of place. */
    val category: String?,
    /** Neighbourhood or administrative area. */
    val area: String?,
    val countryCode: String?,
    val address: String?,
    val phone: String?,
    /** Raw OpenStreetMap `opening_hours` value. */
    val openingHours: String?,
    val point: GeoPoint,
    /** Null without a position to measure from. */
    val distanceMeters: Double?,
)

private fun SQLiteStatement.toResult(columns: Map<String, Int>, from: GeoPoint?): OfflineResult {
    fun text(name: String) = columns.getValue(name).let { if (isNull(it)) null else getText(it) }
    val point = GeoPoint(getDouble(columns.getValue("lat")), getDouble(columns.getValue("lng")))
    return OfflineResult(
        id = text("source_id").orEmpty(),
        kind = text("kind").orEmpty(),
        name = text("name").orEmpty(),
        category = text("category"),
        area = text("area"),
        countryCode = text("country"),
        address = text("address"),
        phone = text("phone"),
        openingHours = text("opening_hours"),
        point = point,
        distanceMeters = from?.let { distanceMeters(it, point) },
    )
}

/** `file:///…`, as the map engine reads it; `File.toURI()` has a single slash. */
private fun fileUrl(file: File) = "file://${file.toURI().rawPath.trimEnd('/')}"

private const val SCHEMA_VERSION = 1L
private const val METERS_PER_DEGREE = 111_195.0
private val spaces = Regex("""[\s\p{Z}]+""")
private val letters = Regex("""[\p{L}\p{N}]""")

private const val SEARCH = """
WITH hits AS MATERIALIZED (
  SELECT e.*, f.rank * e.importance AS score,
         (e.lat - ?1) * (e.lat - ?1)
       + (e.lng - ?2) * ?3 * (e.lng - ?2) * ?3 AS d2
    FROM entries_fts AS f
    JOIN entries AS e ON e.id = f.rowid
   WHERE entries_fts MATCH ?4
   ORDER BY score
   LIMIT 200
)
SELECT *, min(d2)
  FROM hits
 GROUP BY CASE kind WHEN 'street' THEN name ELSE id END
 ORDER BY score, d2
 LIMIT ?5"""

private const val NEARBY = """
SELECT e.*, (e.lat - ?1) * (e.lat - ?1)
          + (e.lng - ?2) * ?3 * (e.lng - ?2) * ?3 AS d2
  FROM entries_rtree AS r
  JOIN entries AS e ON e.id = r.id
 WHERE r.max_lng >= ?2 - ?5 AND r.min_lng <= ?2 + ?5
   AND r.max_lat >= ?1 - ?4 AND r.min_lat <= ?1 + ?4
   AND e.kind = 'place' AND (?6 IS NULL OR e.category = ?6)
   AND d2 <= ?4 * ?4
 ORDER BY d2
 LIMIT ?7"""
