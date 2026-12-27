package org.openafricamaps.estate

import io.ktor.http.HttpStatusCode
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.time.Duration.Companion.days
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.put

class TalksTest {
    @Test
    fun `ecrire, repondre, visiter`() = Bench.run {
        val moussa = person("+22370000002", "Moussa")
        val awa = person("+22370000003", "Awa")
        val fanta = person("+22370000005", "Fanta")
        val id = moussa.published()
        nobody.post("/listings/$id/messages") { put("text", "Bonjour") }.refused(401, "SIGNED_OUT")
        moussa.post("/listings/$id/messages") { put("text", "Moi") }.refused(409, "OWN_LISTING")
        awa.post("/listings/$id/messages") { put("text", "  ") }.refused(422, "INVALID")

        val talk = awa.post("/listings/$id/messages") { put("text", "Toujours libre ?") }.ok(HttpStatusCode.Created)["conversation"]["id"].text
        assertEquals(talk, awa.post("/listings/$id/messages") { put("text", "Bonjour ?") }.ok(HttpStatusCode.Created)["conversation"]["id"].text)
        assertEquals(2, moussa.get("/conversations/unread").ok()["unread"].number)
        val inbox = moussa.get("/conversations").ok().items.single()
        assertEquals("Awa", inbox["with"].text)
        assertEquals("true", inbox["owner"].text)

        val read = moussa.get("/conversations/$talk").ok()["messages"].items
        assertEquals(listOf("Toujours libre ?", "Bonjour ?"), read.map { it["text"].text })
        assertEquals(0, moussa.get("/conversations/unread").ok()["unread"].number)
        assertEquals(1, moussa.get("/conversations/$talk?after=${read[0]["id"].text}").ok()["messages"].items.size)

        val asked = awa.post("/conversations/$talk/messages") { put("visitAt", (watch.now + 2.days).toString()) }.ok(HttpStatusCode.Created)["messages"].items.last()
        awa.post("/conversations/$talk/messages") { put("visitAt", (watch.now - 2.days).toString()) }.refused(422, "INVALID")
        awa.post("/visits/${asked["id"].text}/answer") { put("accepted", true) }.refused(403, "FORBIDDEN")
        val answered = moussa.post("/visits/${asked["id"].text}/answer") { put("accepted", true) }.ok()["messages"].items.last()
        assertEquals("accepted", answered["visitAnswer"].text)

        // Une troisième personne ne lit rien, ne répond à rien.
        fanta.get("/conversations/$talk").refused(404, "NOT_FOUND")
        fanta.post("/conversations/$talk/messages") { put("text", "Coucou") }.refused(404, "NOT_FOUND")
        fanta.post("/visits/${asked["id"].text}/answer") { put("accepted", false) }.refused(404, "NOT_FOUND")
        fanta.post("/conversations/$talk/block") { put("blocked", true) }.refused(404, "NOT_FOUND")
    }

    @Test
    fun `fermer une conversation arrete les deux`() = Bench.run {
        val moussa = person("+22370000002", "Moussa")
        val awa = person("+22370000003", "Awa")
        val id = moussa.published()
        val talk = awa.post("/listings/$id/messages") { put("text", "Bonjour") }.ok(HttpStatusCode.Created)["conversation"]["id"].text
        assertEquals("me", moussa.post("/conversations/$talk/block") { put("blocked", true) }.ok()["conversation"]["blocked"].text)
        awa.post("/conversations/$talk/messages") { put("text", "Allô ?") }.refused(409, "BLOCKED")
        awa.post("/listings/$id/messages") { put("text", "Allô ?") }.refused(409, "BLOCKED")
        awa.post("/conversations/$talk/block") { put("blocked", false) }.refused(403, "FORBIDDEN")
        assertNull(moussa.post("/conversations/$talk/block") { put("blocked", false) }.ok()["conversation"]["blocked"])
    }

    @Test
    fun `le numero demande un compte et le respect du choix`() = Bench.run {
        val moussa = person("+22370000002", "Moussa")
        val awa = person("+22370000003", "Awa")
        val open = moussa.published()
        val closed = moussa.published(change = mapOf("showPhone" to JsonPrimitive(false)))
        nobody.post("/listings/$open/phone").refused(401, "SIGNED_OUT")
        assertEquals(moussa.phone, awa.post("/listings/$open/phone").ok()["number"].text)
        awa.post("/listings/$closed/phone").refused(404, "NOT_FOUND")
        assertEquals(false, moussa.phone in nobody.get("/listings/$open").ok().toString())
        assertEquals(1, moussa.get("/listings/$open").ok()["mine"]["calls"].number)
    }

    @Test
    fun `un signalement se traite et laisse une trace`() = Bench.run {
        val moussa = person("+22370000002", "Moussa")
        val awa = person("+22370000003", "Awa")
        val fanta = person("+22370000005", "Fanta")
        val id = moussa.published()
        val twin = moussa.published()
        moussa.post("/listings/$id/reports") { put("reason", "scam") }.refused(409, "OWN_LISTING")
        awa.post("/listings/$id/reports") { put("reason", "jalousie") }.refused(422, "INVALID")
        awa.post("/listings/$id/reports") { put("reason", "taken"); put("details", "Déjà loué.") }.ok(HttpStatusCode.NoContent)
        fanta.post("/listings/$id/reports") { put("reason", "scam") }.ok(HttpStatusCode.NoContent)

        val team = moderator()
        assertEquals(2, team.get("/moderation/reports").ok().items.size)
        val case = team.get("/moderation/listings/$id").ok()
        assertEquals(twin, case["twins"].items.single()["id"].text)
        val report = case["reports"].items[0]["id"].text
        team.post("/moderation/reports/$report/close") { put("outcome", "suspended"); put("note", "Bien déjà loué, signalé deux fois.") }.ok(HttpStatusCode.NoContent)
        assertEquals(0, team.get("/moderation/reports").ok().items.size, "Retirer l'annonce ferme les deux")
        nobody.get("/listings/$id").refused(404, "NOT_FOUND")
        assertEquals("Bien déjà loué, signalé deux fois.", moussa.get("/listings/$id").ok()["mine"]["reviewNote"].text)
        team.post("/moderation/reports/$report/close") { put("outcome", "kept") }.refused(409, "STATUS")
        val journal = team.get("/moderation/journal").ok().items.map { it["action"].text }
        assertEquals(listOf("report.suspended", "listing.suspend", "listing.publish", "listing.publish"), journal)
        val summary = team.get("/moderation/summary").ok()
        assertEquals(1, summary["published"].number)
        assertEquals(30, summary["days"].items.size)
        assertEquals(1, team.get("/moderation/listings?status=suspended").ok()["total"].number)
        assertEquals(2, team.get("/moderation/listings?q=70000002").ok()["total"].number)
        assertEquals("Moussa", team.get("/moderation/members?q=mous").ok().items.single()["name"].text)
    }
}
