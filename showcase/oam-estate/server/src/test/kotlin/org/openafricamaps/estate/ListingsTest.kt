package org.openafricamaps.estate

import io.ktor.client.request.get
import io.ktor.client.statement.readRawBytes
import io.ktor.http.HttpStatusCode
import java.io.ByteArrayInputStream
import javax.imageio.ImageIO
import kotlin.math.abs
import kotlin.test.Test
import kotlin.test.assertContentEquals
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlin.time.Duration.Companion.days
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.add
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import org.openafricamaps.estate.core.Upkeep

class ListingsTest {
    @Test
    fun `d'un brouillon a une annonce en ligne`() = Bench.run {
        val moussa = person("+22370000002", "Moussa")
        val id = moussa.post("/my/listings") { put("deal", "rent"); put("kind", "apartment") }.ok(HttpStatusCode.Created)["card"]["id"].text
        val refusal = moussa.post("/my/listings/$id/submit").refused(422, "INVALID")
        assertEquals(setOf("photos", "spot", "price", "rooms", "title", "description", "depositMonths"), (refusal["fields"] as Map<*, *>).keys)

        moussa.put("/my/listings/$id", Bench.listing()).ok()
        moussa.photo(id).ok(HttpStatusCode.Created)
        assertEquals("pending", moussa.post("/my/listings/$id/submit").ok()["card"]["status"].text)
        nobody.get("/listings/$id").refused(404, "NOT_FOUND")
        assertEquals(0, nobody.get("/listings").ok()["total"].number)

        val team = moderator()
        team.post("/moderation/listings/$id/decision") { put("decision", "reject") }.refused(422, "INVALID")
        team.post("/moderation/listings/$id/decision") { put("decision", "reject"); put("note", "La photo ne montre pas le bien.") }.ok()
        val back = moussa.get("/listings/$id").ok()
        assertEquals("La photo ne montre pas le bien.", back["mine"]["reviewNote"].text)

        moussa.post("/my/listings/$id/submit").ok()
        team.post("/moderation/listings/$id/decision") { put("decision", "publish") }.ok()
        val seen = nobody.get("/listings/$id").ok()
        assertEquals("Badalabougou", seen["card"]["locality"].text)
        assertEquals("600000", seen["moveIn"].text)
        assertNull(seen["mine"])
        assertEquals(1, nobody.get("/listings").ok()["total"].number)
    }

    @Test
    fun `la vraie porte ne sort jamais du serveur`() = Bench.run {
        val moussa = person("+22370000002", "Moussa")
        val id = moussa.published(change = mapOf("exact" to JsonPrimitive(false)))
        val body = nobody.get("/listings/$id").ok()
        val latitude = body["card"]["point"]["latitude"].text.toDouble()
        val longitude = body["card"]["point"]["longitude"].text.toDouble()
        val meters = kotlin.math.hypot((latitude - HILL.latitude) * 111_195, (longitude - HILL.longitude) * 108_500)
        assertTrue(meters in 119.0..301.0, "à $meters m")
        assertEquals("", body["landmark"].text)
        assertEquals("", body["plusCode"].text)
        assertNull(body["mine"])
        assertEquals(body["card"]["point"], nobody.get("/listings/$id").ok()["card"]["point"], "Demander deux fois n'apprend rien")

        // La recherche ne trahit pas la porte non plus : un petit cadre autour d'elle ne trouve rien.
        val tight = listOf(HILL.longitude - 0.0005, HILL.latitude - 0.0005, HILL.longitude + 0.0005, HILL.latitude + 0.0005).joinToString(",")
        assertEquals(0, nobody.get("/listings?box=$tight").ok()["total"].number)
        assertEquals(0, nobody.get("/listings/pins?box=$tight").ok()["total"].number)

        // L'annonceur et l'équipe, eux, la voient.
        assertEquals(HILL.latitude, moussa.get("/listings/$id").ok()["mine"]["spot"]["latitude"].text.toDouble())
        assertEquals(HILL.latitude, moderator().get("/moderation/listings/$id").ok()["spot"]["latitude"].text.toDouble())
    }

    @Test
    fun `changer le bien se relit, changer le prix non`() = Bench.run {
        val moussa = person("+22370000002", "Moussa")
        val id = moussa.published()
        val cheaper = moussa.put("/my/listings/$id", Bench.listing(change = mapOf("price" to JsonPrimitive(170_000)))).ok()
        assertEquals("published", cheaper["card"]["status"].text)
        assertEquals("200000", cheaper["card"]["previousPrice"].text)
        val dearer = moussa.put("/my/listings/$id", Bench.listing(change = mapOf("price" to JsonPrimitive(210_000)))).ok()
        assertNull(dearer["card"]["previousPrice"], "Une hausse n'est pas une promotion")

        val other = moussa.put("/my/listings/$id", Bench.listing(change = mapOf("title" to JsonPrimitive("Villa avec piscine"), "price" to JsonPrimitive(210_000)))).ok()
        assertEquals("pending", other["card"]["status"].text)
        nobody.get("/listings/$id").refused(404, "NOT_FOUND")
    }

    @Test
    fun `une annonce expire, se prolonge, puis se conclut`() = Bench.run {
        val moussa = person("+22370000002", "Moussa")
        val id = moussa.published()
        services.db.tx { run("update listings set expires_at = now() - interval '1 hour'") }
        Upkeep(services.db).once()
        nobody.get("/listings/$id").refused(404, "NOT_FOUND")
        moussa.post("/my/listings/$id/resume").refused(409, "STATUS")
        assertEquals("published", moussa.post("/my/listings/$id/renew").ok()["card"]["status"].text)
        moussa.post("/my/listings/$id/pause").ok()
        assertEquals(0, nobody.get("/listings").ok()["total"].number)
        moussa.post("/my/listings/$id/resume").ok()
        moussa.post("/my/listings/$id/close").ok()
        nobody.get("/listings/$id").refused(404, "NOT_FOUND")
        moussa.post("/my/listings/$id/renew").refused(409, "STATUS")
    }

    @Test
    fun `personne ne touche a l'annonce d'un autre`() = Bench.run {
        val moussa = person("+22370000002", "Moussa")
        val awa = person("+22370000003", "Awa")
        val id = moussa.published()
        val photo = moussa.get("/listings/$id").ok()["photos"].items[0]["id"].text
        awa.put("/my/listings/$id", Bench.listing()).refused(404, "NOT_FOUND")
        awa.delete("/my/listings/$id").refused(404, "NOT_FOUND")
        awa.photo(id).refused(404, "NOT_FOUND")
        awa.delete("/my/listings/$id/photos/$photo").refused(404, "NOT_FOUND")
        for (action in listOf("submit", "pause", "resume", "close", "renew")) awa.post("/my/listings/$id/$action").refused(404, "NOT_FOUND")
        for (path in listOf("/me", "/favorites", "/my/listings", "/conversations")) nobody.get(path).refused(401, "SIGNED_OUT")
        nobody.get("/listings/pas-un-identifiant").refused(404, "NOT_FOUND")

        // Un brouillon n'existe que pour son auteur et pour l'équipe.
        val secret = moussa.draft()
        awa.get("/listings/$secret").refused(404, "NOT_FOUND")
        moderator().get("/listings/$secret").ok()
    }

    @Test
    fun `un terrain n'a pas de chambres et une vente pas de caution`() = Bench.run {
        val moussa = person("+22370000002", "Moussa")
        val made = moussa.put(
            "/my/listings/${moussa.draft()}",
            Bench.listing(change = mapOf("kind" to JsonPrimitive("land"), "deal" to JsonPrimitive("sale"), "bedrooms" to JsonPrimitive(3), "furnished" to JsonPrimitive(true), "papers" to JsonPrimitive("title_deed"))),
        ).ok()
        assertNull(made["card"]["rooms"])
        assertNull(made["card"]["bedrooms"])
        assertNull(made["depositMonths"])
        assertNull(made["moveIn"])
        assertEquals("false", made["card"]["furnished"].text)
        assertEquals("title_deed", made["papers"].text)
        val bad = moussa.post("/my/listings") { put("deal", "gift"); put("kind", "boat"); put("price", -4) }.refused(422, "INVALID")
        assertEquals(setOf("deal", "kind", "price"), (bad["fields"] as Map<*, *>).keys)
    }

    @Test
    fun `une photo perd sa position GPS et retrouve son sens`() = Bench.run {
        val moussa = person("+22370000002", "Moussa")
        val id = moussa.draft()
        // Un JPEG couché, avec un EXIF qui dit « tourné d'un quart » et cache un secret.
        val exif = byteArrayOf(0xFF.toByte(), 0xE1.toByte(), 0, 46) + "Exif\u0000\u0000MM".toByteArray() +
            byteArrayOf(0, 42, 0, 0, 0, 8, 0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0) + "SECRET-GPS\u0000\u0000".toByteArray()
        val plain = Bench.picture(900, 600)
        val shot = plain.copyOfRange(0, 2) + exif + plain.copyOfRange(2, plain.size)
        val photo = moussa.photo(id, shot).ok(HttpStatusCode.Created)["photos"].items[1]
        assertEquals(600 to 900, photo["width"].number to photo["height"].number)

        val saved = http.get(photo["url"].text).readRawBytes()
        assertFalse("SECRET-GPS" in String(saved, Charsets.ISO_8859_1))
        assertFalse("Exif" in String(saved, Charsets.ISO_8859_1))
        val small = ImageIO.read(ByteArrayInputStream(http.get(photo["small"].text).readRawBytes()))
        assertEquals(480, small.height)
        // L'orange était en haut de l'image couchée : tournée d'un quart, il est à droite.
        assertTrue(abs((small.getRGB(small.width - 20, 200) shr 8 and 0xFF) - 200) < 30)
        assertTrue((small.getRGB(20, 200) and 0xFFFFFF) < 0x202020)
    }

    @Test
    fun `ce qui n'est pas une photo est refuse`() = Bench.run {
        val moussa = person("+22370000002", "Moussa")
        val id = moussa.draft()
        moussa.photo(id, "<?php system(\$_GET['c']);".toByteArray()).refused(422, "BAD_PHOTO")
        moussa.photo(id, Bench.picture().copyOfRange(0, 900)).let { assertTrue(it.status.value in setOf(201, 422)) }
        moussa.photo(id, ByteArray(13 * 1024 * 1024)).let { assertEquals(413, it.status.value) }
        for (name in listOf("../../build.gradle.kts", "..%2F..%2Fbuild.gradle.kts", "x.jpg")) assertEquals(404, http.get("/photos/$name").status.value)
        repeat(12) { moussa.photo(id, Bench.picture(60, 40, "png")) }
        moussa.photo(id).refused(409, "TOO_MANY")
    }

    @Test
    fun `l'ordre des photos se choisit`() = Bench.run {
        val moussa = person("+22370000002", "Moussa")
        val id = moussa.draft()
        moussa.photo(id).ok(HttpStatusCode.Created)
        val before = moussa.photo(id).ok(HttpStatusCode.Created)["photos"].items.map { it["id"].text }
        val after = moussa.put("/my/listings/$id/photos", buildJsonObject { put("photos", buildJsonArray { before.reversed().forEach { add(it) } }) }).ok()
        assertContentEquals(before.reversed(), after["photos"].items.map { it["id"].text })
        moussa.put("/my/listings/$id/photos", buildJsonObject { put("photos", buildJsonArray { add(before[0]) }) }).refused(422, "INVALID")
        assertEquals(2, moussa.delete("/my/listings/$id/photos/${before[0]}").ok()["photos"].items.size)
    }

    @Test
    fun `sans carte, une annonce s'ecrit quand meme`() = Bench.run {
        val moussa = person("+22370000002", "Moussa")
        maps.silent = true
        val id = moussa.draft()
        assertNull(moussa.get("/listings/$id").ok()["card"]["locality"])
        maps.silent = false
        moussa.post("/my/listings/$id/submit").ok()
        assertEquals("Badalabougou", moussa.get("/listings/$id").ok()["card"]["locality"].text)
    }

    @Test
    fun `les favoris gardent une annonce retiree`() = Bench.run {
        val moussa = person("+22370000002", "Moussa")
        val awa = person("+22370000003", "Awa")
        val id = moussa.published()
        awa.put("/favorites/$id").ok(HttpStatusCode.NoContent)
        awa.put("/favorites/$id").ok(HttpStatusCode.NoContent)
        assertEquals("true", awa.get("/listings").ok()["listings"].items[0]["favorite"].text)
        assertEquals("false", nobody.get("/listings").ok()["listings"].items[0]["favorite"].text)
        moussa.post("/my/listings/$id/close").ok()
        assertEquals("closed", awa.get("/favorites").ok().items.single()["status"].text)
        awa.get("/listings/$id").ok()
        awa.delete("/favorites/$id").ok(HttpStatusCode.NoContent)
        awa.get("/listings/$id").refused(404, "NOT_FOUND")
    }

    @Test
    fun `un prix median demande cinq annonces`() = Bench.run {
        val moussa = person("+22370000002", "Moussa")
        val ids = listOf(100_000, 150_000, 200_000, 900_000).map { moussa.published(change = mapOf("price" to JsonPrimitive(it))) }
        assertNull(nobody.get("/listings/${ids[0]}").ok()["market"] ?: JsonNull.takeIf { false })
        moussa.published(change = mapOf("price" to JsonPrimitive(120_000)))
        val market = nobody.get("/listings/${ids[0]}").ok()["market"]
        assertEquals("150000", market["median"].text)
        assertEquals(5, market["count"].number)
    }

    @Test
    fun `les lectures de l'annonceur ne comptent pas`() = Bench.run {
        val moussa = person("+22370000002", "Moussa")
        val id = moussa.published()
        repeat(3) { nobody.get("/listings/$id").ok() }
        moussa.get("/listings/$id").ok()
        assertEquals(3, moussa.get("/listings/$id").ok()["mine"]["views"].number)
        watch.pass(1.days)
    }
}
