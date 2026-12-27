package org.openafricamaps.estate

import io.ktor.http.HttpStatusCode
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlin.time.Duration.Companion.days
import kotlin.time.Duration.Companion.minutes
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.put
import org.openafricamaps.estate.accounts.phoneOf

class AccountsTest {
    @Test
    fun `le meme numero s'ecrit de plusieurs facons`() {
        for (typed in listOf("70 12 34 56", "+223 70-12-34-56", "0022370123456", "70.12.34.56")) assertEquals("+22370123456", phoneOf(typed, "223"))
        for (typed in listOf("", "70", "+22", "bonjour", "+0123456789", "70 12 34 5a")) assertNull(phoneOf(typed, "223"), typed)
    }

    @Test
    fun `un numero et un code suffisent pour entrer`() = Bench.run {
        val sent = nobody.post("/sign-in/code") { put("phone", "70 12 34 56") }.ok()
        assertEquals("true", sent["newcomer"].text)
        assertNull(sent["screenCode"], "Un SMS est parti : le code ne revient pas dans la réponse")
        assertEquals("+22370123456", texts.single().first)

        nobody.post("/sign-in") { put("phone", "70123456"); put("code", texts.last().second) }.refused(422, "INVALID").also { assertTrue("name" in it["fields"].toString()) }
        val signed = nobody.post("/sign-in") { put("phone", "70123456"); put("code", texts.last().second); put("name", " Awa Coulibaly ") }.ok()
        assertEquals("Awa Coulibaly", signed["me"]["name"].text)

        val awa = Person(signed["token"].text, "", "")
        assertEquals("+22370123456", awa.get("/me").ok()["phone"].text)
        awa.post("/sign-out").ok(HttpStatusCode.NoContent)
        awa.get("/me").refused(401, "SIGNED_OUT")
    }

    @Test
    fun `un code sert une fois, dix minutes et cinq essais`() = Bench.run {
        person("+22370000001")
        nobody.post("/sign-in") { put("phone", "+22370000001"); put("code", texts.last().second) }.refused(401, "WRONG_CODE")

        nobody.post("/sign-in/code") { put("phone", "+22370000001") }.ok()
        nobody.post("/sign-in/code") { put("phone", "+22370000001") }.refused(429, "WAIT")
        watch.pass(11.minutes)
        nobody.post("/sign-in") { put("phone", "+22370000001"); put("code", texts.last().second) }.refused(401, "WRONG_CODE")

        nobody.post("/sign-in/code") { put("phone", "+22370000001") }.ok()
        val good = texts.last().second
        val wrong = if (good == "111111") "222222" else "111111"
        repeat(5) { nobody.post("/sign-in") { put("phone", "+22370000001"); put("code", wrong) }.refused(401, "WRONG_CODE") }
        nobody.post("/sign-in") { put("phone", "+22370000001"); put("code", good) }.refused(401, "WRONG_CODE")
    }

    @Test
    fun `une session dure tant qu'elle sert`() = Bench.run {
        val awa = person("+22370000001")
        repeat(3) {
            watch.pass(50.days)
            awa.get("/me").ok()
        }
        watch.pass(61.days)
        awa.get("/me").refused(401, "SIGNED_OUT")
    }

    @Test
    fun `une personne suspendue sort aussitot et ses annonces aussi`() = Bench.run {
        val moussa = person("+22370000002", "Moussa")
        val id = moussa.published()
        val team = moderator()
        team.post("/moderation/members/${moussa.id}/suspend") { put("suspended", true) }.refused(422, "INVALID")
        team.post("/moderation/members/${moussa.id}/suspend") { put("suspended", true); put("note", "Fausses annonces répétées.") }.ok()
        moussa.get("/me").refused(401, "SIGNED_OUT")
        nobody.get("/listings/$id").refused(404, "NOT_FOUND")
        watch.pass(1.minutes)
        nobody.post("/sign-in/code") { put("phone", moussa.phone) }.ok()
        nobody.post("/sign-in") { put("phone", moussa.phone); put("code", texts.last().second) }.refused(403, "SUSPENDED")
    }

    @Test
    fun `effacer son compte efface ses traces`() = Bench.run {
        val moussa = person("+22370000002", "Moussa")
        val awa = person("+22370000003", "Awa")
        val id = moussa.published()
        val photo = nobody.get("/listings/$id").ok()["photos"].items[0]["url"].text
        awa.post("/listings/$id/messages") { put("text", "Bonjour") }.ok(HttpStatusCode.Created)
        moussa.delete("/me").ok(HttpStatusCode.NoContent)
        nobody.get("/listings/$id").refused(404, "NOT_FOUND")
        assertEquals(0, awa.get("/conversations").ok().items.size)
        assertNull(services.photos.file(photo.substringAfterLast('/')))
        // Le même numéro peut revenir, comme un nouveau compte.
        watch.pass(1.minutes)
        assertTrue(person(moussa.phone, "Moussa").id != moussa.id)
    }

    @Test
    fun `personne ne se donne un role`() = Bench.run {
        val awa = person("+22370000001")
        awa.patch("/me") { put("name", "Awa D."); put("role", JsonPrimitive("admin")) }.ok()
        assertEquals("member", awa.get("/me").ok()["role"].text)
        for (path in listOf("summary", "listings", "reports", "members", "journal")) awa.get("/moderation/$path").refused(403, "FORBIDDEN")
        moderator().post("/moderation/members/${awa.id}/role") { put("role", "admin") }.refused(403, "FORBIDDEN")
    }
}
