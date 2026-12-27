package org.openafricamaps.estate

import io.ktor.http.HttpStatusCode
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.addJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlinx.serialization.json.putJsonObject
import org.openafricamaps.estate.maps.Point

class SearchTest {
    private suspend fun Bench.titles(query: String) = nobody.get("/listings?$query").ok()["listings"].items.map { it["title"].text }

    @Test
    fun `chaque filtre retire ce qu'il dit`() = Bench.run {
        val moussa = person("+22370000002", "Moussa")
        val agency = person("+22370000004", "Djoliba", "agency")
        fun of(title: String, vararg change: Pair<String, Any>) = (change.toMap() + ("title" to title)).mapValues { (_, value) ->
            when (value) {
                is Int -> JsonPrimitive(value)
                is Boolean -> JsonPrimitive(value)
                is List<*> -> JsonArray(value.map { JsonPrimitive(it.toString()) })
                else -> JsonPrimitive(value.toString())
            }
        }
        moussa.published(change = of("Petit appartement", "price" to 90_000, "surface" to 40, "rooms" to 1))
        moussa.published(change = of("Grand appartement", "price" to 400_000, "surface" to 160, "rooms" to 5, "furnished" to true, "features" to listOf("water", "parking")))
        agency.published(change = of("Boutique au marché", "kind" to "shop", "price" to 150_000, "surface" to 25))
        agency.published(change = of("Terrain avec titre", "kind" to "land", "deal" to "sale", "price" to 12_000_000, "surface" to 300, "papers" to "title_deed"))

        assertEquals(4, titles("").size)
        assertEquals(listOf("Terrain avec titre"), titles("deal=sale"))
        assertEquals(listOf("Boutique au marché", "Terrain avec titre").sorted(), titles("kind=shop,land").sorted())
        assertEquals(listOf("Petit appartement", "Boutique au marché"), titles("deal=rent&priceMax=150000&sort=cheap"))
        assertEquals(listOf("Grand appartement"), titles("priceMin=150001&deal=rent"))
        assertEquals(listOf("Petit appartement"), titles("surfaceMin=30&surfaceMax=60"))
        assertEquals(listOf("Grand appartement"), titles("rooms=4"))
        assertEquals(listOf("Grand appartement"), titles("furnished=true"))
        assertEquals(listOf("Grand appartement"), titles("features=parking,water"))
        assertEquals(listOf("Terrain avec titre"), titles("titled=true"))
        assertEquals(2, titles("owners=agency").size)
        assertEquals("Terrain avec titre", titles("sort=dear").first())
        nobody.get("/listings?kind=boat").refused(422, "INVALID")
        nobody.get("/listings?box=1,2,3").refused(422, "INVALID")
        nobody.get("/listings?rooms=beaucoup").refused(422, "INVALID")
        nobody.get("/listings?zone=inconnue").refused(410, "ZONE_GONE")
        val number = nobody.get("/listings?deal=sale").ok()["listings"].items[0]["number"].number
        assertEquals(listOf("Terrain avec titre"), titles("number=$number"))
    }

    @Test
    fun `les pages se suivent sans trou ni doublon, meme a prix egal`() = Bench.run {
        val moussa = person("+22370000002", "Moussa")
        repeat(7) { moussa.published(change = mapOf("title" to JsonPrimitive("Appartement $it"), "price" to JsonPrimitive(if (it < 4) 100_000 else 200_000))) }
        for (sort in listOf("recent", "cheap", "dear")) {
            val seen = mutableListOf<String>()
            var cursor: String? = null
            do {
                val page = nobody.get("/listings?size=3&sort=$sort${cursor?.let { "&cursor=$it" }.orEmpty()}").ok()
                assertEquals(7, page["total"].number)
                seen += page["listings"].items.map { it["id"].text }
                cursor = page["next"]?.text
            } while (cursor != null)
            assertEquals(7, seen.size, sort)
            assertEquals(7, seen.toSet().size, sort)
        }
        nobody.get("/listings?cursor=n%27importe").refused(422, "BAD_CURSOR")
    }

    @Test
    fun `chercher dans un quartier, un trajet, un contour`() = Bench.run {
        val moussa = person("+22370000002", "Moussa")
        moussa.published(HILL, mapOf("title" to JsonPrimitive("Au sud du fleuve")))
        moussa.published(MARKET, mapOf("title" to JsonPrimitive("Au nord du fleuve")))

        val hits = nobody.get("/localities?q=badala").ok().items
        assertEquals("Badalabougou" to 1, hits.single()["name"].text to hits.single()["count"].number)
        assertEquals(2, nobody.get("/localities").ok().items.size)
        assertEquals(listOf("Au sud du fleuve"), titles("locality=south"))
        val outline = nobody.get("/localities/south").ok()
        assertEquals("true", outline["approximate"].text)
        assertEquals(5, outline["polygons"].items[0].items[0].items.size)
        val asked = maps.asked
        nobody.get("/localities/south").ok()
        assertEquals(asked, maps.asked, "Le contour ne se demande qu'une fois")

        suspend fun travel(from: Point, minutes: Int) = nobody.post("/zones/travel") {
            putJsonObject("from") { put("latitude", from.latitude); put("longitude", from.longitude) }
            put("minutes", minutes); put("name", "Marché rose")
        }
        val near = travel(MARKET, 10).ok()
        assertEquals("10 min à moto de Marché rose", near["label"].text)
        assertEquals(listOf("Au nord du fleuve"), titles("zone=${near["id"].text}"))
        assertEquals(2, titles("zone=${travel(MARKET, 30).ok()["id"].text}").size)
        assertEquals(near["id"], travel(MARKET, 10).ok()["id"])
        travel(MARKET, 90).refused(422, "INVALID")
        travel(Point(25.0, -8.0), 10).refused(422, "UNREACHABLE")
        maps.silent = true
        travel(MARKET, 25).refused(503, "MAPS_UNAVAILABLE")

        suspend fun drawn(vararg points: Pair<Double, Double>) = nobody.post("/zones/drawn") {
            putJsonArray("points") { points.forEach { (y, x) -> addJsonObject { put("latitude", y); put("longitude", x) } } }
        }
        // Un huit : le doigt s'est croisé. La surface reste cherchable.
        val eight = drawn(12.61 to -8.0, 12.63 to -8.0, 12.61 to -7.98, 12.63 to -7.98).ok()
        assertEquals(2, eight["polygons"].items.size)
        assertEquals(listOf("Au sud du fleuve"), titles("zone=${eight["id"].text}"))
        drawn(12.61 to -8.0, 12.63 to -7.98).refused(422, "INVALID")
        drawn(12.6 to -8.0, 12.6 to -7.9, 12.6 to -7.8).refused(422, "INVALID")
    }

    @Test
    fun `les alentours se gardent, et une carte muette le dit`() = Bench.run {
        val id = person("+22370000002", "Moussa").published()
        maps.silent = true
        nobody.get("/listings/$id/around").refused(503, "MAPS_UNAVAILABLE")
        maps.silent = false
        assertEquals("Pharmacie du Fleuve", nobody.get("/listings/$id/around").ok().items[0]["nearest"].text)
        maps.silent = true
        assertEquals(1, nobody.get("/listings/$id/around").ok().items.size)
    }

    @Test
    fun `mon trajet va au point montre, pas a la porte`() = Bench.run {
        val id = person("+22370000002", "Moussa").published(change = mapOf("exact" to JsonPrimitive(false)))
        suspend fun trip(from: Point, mode: String = "motorcycle") = nobody.post("/listings/$id/trip") {
            putJsonObject("from") { put("latitude", from.latitude); put("longitude", from.longitude) }
            put("mode", mode)
        }
        val trip = trip(MARKET).ok()
        assertEquals(12, trip["minutes"].number)
        val end = trip["line"].items.last()
        assertEquals(nobody.get("/listings/$id").ok()["card"]["point"], end)
        assertTrue(end["latitude"].text.toDouble() != HILL.latitude)
        trip(MARKET, "avion").refused(422, "INVALID")
        trip(Point(120.0, 0.0)).refused(422, "INVALID")
        trip(Point(25.0, -8.0)).refused(422, "UNREACHABLE")
        maps.silent = true
        trip(MARKET).refused(503, "MAPS_UNAVAILABLE")
    }

    @Test
    fun `la carte recoit des epingles legeres`() = Bench.run {
        val moussa = person("+22370000002", "Moussa")
        repeat(3) { moussa.published() }
        val pins = nobody.get("/listings/pins?deal=rent").ok()
        assertEquals(3, pins["total"].number)
        assertTrue(pins["pins"].items.all { it["title"] == null && it["price"].number == 200_000 })
        nobody.post("/zones/drawn") { put("points", buildJsonArray { }) }.refused(422, "INVALID")
        nobody.put("/favorites/x", buildJsonObject { }).refused(401, "SIGNED_OUT")
        assertEquals(HttpStatusCode.OK, nobody.get("/listings/pins?box=-8.1,12.5,-7.9,12.7").status)
    }
}
