package org.openafricamaps.estate.listings

import java.util.UUID
import kotlin.time.Clock
import kotlin.time.Duration.Companion.days
import org.openafricamaps.estate.accounts.Member
import org.openafricamaps.estate.core.Config
import org.openafricamaps.estate.core.Db
import org.openafricamaps.estate.core.Row
import org.openafricamaps.estate.core.Sql
import org.openafricamaps.estate.core.check
import org.openafricamaps.estate.core.conflict
import org.openafricamaps.estate.core.notFound
import org.openafricamaps.estate.listings.Search.Companion.card
import org.openafricamaps.estate.maps.MapsUnavailable
import org.openafricamaps.estate.maps.Point
import org.openafricamaps.estate.maps.Spot

/** La vie d'une annonce : brouillon, relecture, en ligne, en pause, conclue. */
class Listings(
    private val db: Db,
    private val config: Config,
    private val places: Places,
    private val photos: Photos,
    private val clock: Clock = Clock.System,
) {
    suspend fun create(owner: Member, draft: Draft): Listing {
        val clean = valid(draft)
        val drafts = db.tx {
            one("select count(*) as n from listings where owner_id = ? and status in ('draft', 'pending')", owner.id) { it.int("n") }!!
        }
        if (drafts >= MAX_DRAFTS) conflict("TOO_MANY", "Vous avez déjà $MAX_DRAFTS annonces en préparation. Terminez-en une d'abord.")
        val id = db.tx {
            one("insert into listings (owner_id, deal, kind, is_demo) values (?, ?, ?, ?) returning id", owner.id, clean.deal, clean.kind, owner.demo) { it.id("id") }!!
        }
        return write(owner, id, clean)
    }

    /** Remplace le contenu. Une annonce en ligne dont le bien change repasse en relecture. */
    suspend fun edit(owner: Member, id: UUID, draft: Draft): Listing = write(owner, id, valid(draft))

    private suspend fun write(owner: Member, id: UUID, draft: Draft): Listing {
        // Avant d'ouvrir la transaction : une base ne doit pas attendre une carte.
        val spot = draft.spot?.let { found(it) }
        db.tx {
            val old = one("select *, ST_Y(spot::geometry) as spot_lat, ST_X(spot::geometry) as spot_lng from listings where id = ? and owner_id = ? for update", id, owner.id) { it.old() }
                ?: notFound()
            val moved = draft.spot != old.spot
            if (spot != null) with(places) { keep(spot, draft.spot) }
            val shown = draft.spot?.let { shownPoint(config.secret, id, it, draft.exact) }
            val price = draft.price
            val dropped = old.published && price != null && old.price != null && price < old.price
            val raised = price != old.price && !dropped
            run(
                """update listings set deal = ?, kind = ?, title = ?, description = ?, price = ?, advance_months = ?, deposit_months = ?,
                       fee_months = ?, surface = ?, rooms = ?, bedrooms = ?, bathrooms = ?, floor = ?, furnished = ?, features = ?, papers = ?,
                       hint = ?, exact = ?, show_phone = ?, updated_at = ?,
                       spot = ST_MakePoint(?, ?)::geography, shown = ST_MakePoint(?, ?)::geography
                   where id = ?""",
                draft.deal, draft.kind, draft.title, draft.description, price, draft.advanceMonths, draft.depositMonths,
                draft.feeMonths, draft.surface, draft.rooms, draft.bedrooms, draft.bathrooms, draft.floor, draft.furnished, draft.features, draft.papers,
                draft.hint, draft.exact, draft.showPhone, clock.now(),
                draft.spot?.longitude, draft.spot?.latitude, shown?.longitude, shown?.latitude, id,
            )
            // Sans réponse de la carte, l'ancien quartier reste juste tant que le bien n'a pas bougé.
            if (spot != null || moved) {
                run(
                    "update listings set locality_id = ?, landmark = ?, plus_code = ? where id = ?",
                    spot?.localityId, spot?.landmark.orEmpty(), spot?.plusCode.orEmpty(), id,
                )
            }
            if (dropped) run("update listings set previous_price = ?, price_changed_at = ? where id = ?", old.price, clock.now(), id)
            if (raised) run("update listings set previous_price = null, price_changed_at = null where id = ?", id)
            if (old.online && old.differs(draft)) {
                run("update listings set status = 'pending', submitted_at = ?, review_note = '' where id = ?", clock.now(), id)
            }
        }
        return read(id, owner)
    }

    suspend fun read(id: UUID, reader: Member?): Listing = db.tx { listing(id, reader) ?: notFound() }

    /** Compte une lecture. L'annonceur et l'équipe ne comptent pas. */
    suspend fun open(id: UUID, reader: Member?): Listing {
        val listing = read(id, reader)
        if (listing.mine == null && reader?.moderates != true) db.tx { run("update listings set views = views + 1 where id = ?", id) }
        return listing
    }

    suspend fun mine(owner: Member): List<Card> = db.tx {
        list("${Search.CARD} where l.owner_id = ? order by l.updated_at desc", owner.id, owner.id) { it.card() }
    }

    suspend fun submit(owner: Member, id: UUID): Listing {
        val listing = own(owner, id)
        if (listing.card.status !in setOf("draft", "rejected", "suspended")) conflict("STATUS", "Cette annonce est déjà envoyée.")
        val missing = listing.mine!!.missing
        check { missing.forEach { field(it, false, MISSING.getValue(it)) } }
        // Le quartier a pu manquer si la carte ne répondait pas à l'écriture.
        if (listing.card.locality == null) {
            found(listing.mine.spot!!)?.let { spot ->
                db.tx {
                    with(places) { keep(spot, listing.mine.spot) }
                    run("update listings set locality_id = ?, landmark = ?, plus_code = ? where id = ?", spot.localityId, spot.landmark, spot.plusCode, id)
                }
            }
        }
        db.tx { run("update listings set status = 'pending', submitted_at = ?, review_note = '' where id = ?", clock.now(), id) }
        return read(id, owner)
    }

    suspend fun pause(owner: Member, id: UUID): Listing = move(owner, id, setOf("published"), "paused", "Seule une annonce en ligne se met en pause.")

    suspend fun resume(owner: Member, id: UUID): Listing = move(owner, id, setOf("paused"), "published", "Cette annonce n'est pas en pause.")

    /** Loué, ou vendu. */
    suspend fun close(owner: Member, id: UUID): Listing =
        move(owner, id, setOf("published", "paused", "expired"), "closed", "Cette annonce n'est pas en ligne.")

    /** Le bien est toujours libre : repart pour une durée entière. */
    suspend fun renew(owner: Member, id: UUID): Listing {
        val listing = own(owner, id)
        if (listing.card.status !in setOf("published", "expired")) conflict("STATUS", "Cette annonce ne se prolonge pas.")
        val now = clock.now()
        db.tx {
            run("update listings set status = 'published', expires_at = ? where id = ?", now + config.listingDays.days, id)
            // Seule une annonce qui avait disparu remonte en tête de liste.
            if (listing.card.status == "expired") run("update listings set published_at = ? where id = ?", now, id)
        }
        return read(id, owner)
    }

    suspend fun delete(owner: Member, id: UUID) {
        own(owner, id)
        val keys = db.tx {
            val keys = list("select key from photos where listing_id = ?", id) { it.text("key") }
            run("delete from listings where id = ?", id)
            keys
        }
        photos.delete(keys)
    }

    // ── Photos ──────────────────────────────────────────────────────────────

    suspend fun addPhoto(owner: Member, id: UUID, bytes: ByteArray): Listing {
        val listing = own(owner, id)
        if (listing.photos.size >= MAX_PHOTOS) conflict("TOO_MANY", "$MAX_PHOTOS photos suffisent. Retirez-en une d'abord.")
        val saved = photos.save(bytes)
        db.tx {
            run(
                """insert into photos (listing_id, key, width, height, position)
                   values (?, ?, ?, ?, (select coalesce(max(position), 0) + 1 from photos where listing_id = ?))""",
                id, saved.key, saved.width, saved.height, id,
            )
            again(id)
        }
        return read(id, owner)
    }

    suspend fun removePhoto(owner: Member, id: UUID, photo: UUID): Listing {
        own(owner, id)
        val key = db.tx { one("delete from photos where id = ? and listing_id = ? returning key", photo, id) { it.text("key") } } ?: notFound("Cette photo n'est plus là.")
        photos.delete(listOf(key))
        return read(id, owner)
    }

    /** La première est celle de la liste. */
    suspend fun sortPhotos(owner: Member, id: UUID, order: List<String>): Listing {
        val listing = own(owner, id)
        check { field("photos", order.toSet() == listing.photos.map { it.id }.toSet() && order.size == listing.photos.size, "Une photo manque dans cet ordre.") }
        db.tx { order.forEachIndexed { index, photo -> run("update photos set position = ? where id = ?::uuid", index + 1, photo) } }
        return read(id, owner)
    }

    // ── Favoris ─────────────────────────────────────────────────────────────

    suspend fun favorite(member: Member, id: UUID, kept: Boolean) = db.tx {
        if (kept) {
            one("select 1 from listings where id = ? and status = 'published'", id) { true } ?: notFound()
            run("insert into favorites (member_id, listing_id) values (?, ?) on conflict do nothing", member.id, id)
        } else {
            run("delete from favorites where member_id = ? and listing_id = ?", member.id, id)
        }
    }

    /** Une annonce retirée reste dans les favoris : l'application dit qu'elle n'est plus disponible. */
    suspend fun favorites(member: Member): List<Card> = db.tx {
        list(
            """${Search.CARD} join favorites k on k.listing_id = l.id and k.member_id = ?
               where l.status in ('published', 'paused', 'closed', 'expired') order by k.created_at desc""",
            member.id, member.id,
        ) { it.card() }
    }

    // ── Contact ─────────────────────────────────────────────────────────────

    class Phone(val number: String, val whatsapp: Boolean)

    suspend fun phone(id: UUID): Phone = db.tx {
        run("update listings set calls = calls + 1 where id = ?", id)
        one(
            "select m.phone, m.whatsapp from listings l join members m on m.id = l.owner_id where l.id = ? and l.status = 'published' and l.show_phone",
            id,
        ) { Phone(it.text("phone"), it.flag("whatsapp")) } ?: notFound("L'annonceur préfère les messages.")
    }

    // ── Lecture ─────────────────────────────────────────────────────────────

    internal fun Sql.listing(id: UUID, reader: Member?): Listing? {
        val photos = list("select id, key, width, height from photos where listing_id = ? order by position", id) {
            Photo(it.id("id").toString(), "/photos/${it.text("key")}.jpg", "/photos/${it.text("key")}-s.jpg", it.int("width"), it.int("height"))
        }
        val listing = one(
            """select c.*, m.name as owner_name, m.created_at as owner_since,
                      ST_Y(c.spot::geometry) as spot_lat, ST_X(c.spot::geometry) as spot_lng,
                      (select count(*) from listings x where x.owner_id = c.owner_id and x.status = 'published') as owner_count,
                      (select count(*) from favorites f where f.listing_id = c.id) as favorites
               from (${Search.CARD} where l.id = ?) c join members m on m.id = c.owner_id""",
            reader?.id, id,
        ) { it.listing(photos, reader) } ?: return null
        val visible = listing.card.status == "published" || listing.mine != null || reader?.moderates == true ||
            (listing.card.favorite && listing.card.status in setOf("paused", "closed", "expired"))
        return if (visible) listing.copy(market = market(listing.card)) else null
    }

    /** Rien sous cinq annonces comparables : une médiane de deux prix ne dit rien. */
    private fun Sql.market(card: Card): Market? {
        val land = card.kind == "land"
        return one(
            """select percentile_cont(0.5) within group (order by ${if (land) "l.price::numeric / l.surface" else "l.price"}) as median, count(*) as n
               from listings l join listings self on self.id = ?::uuid
               where l.status = 'published' and l.locality_id = self.locality_id and l.deal = self.deal and l.kind = self.kind
                 ${if (land) "and l.surface > 0" else ""}""",
            card.id,
        ) { if (it.int("n") < 5) null else Market(it.double("median").toLong(), it.int("n"), land) }
    }

    private suspend fun own(owner: Member, id: UUID): Listing = read(id, owner).also { if (it.mine == null) notFound() }

    private suspend fun move(owner: Member, id: UUID, from: Set<String>, to: String, refusal: String): Listing {
        if (own(owner, id).card.status !in from) conflict("STATUS", refusal)
        db.tx { run("update listings set status = ?, updated_at = ? where id = ?", to, clock.now(), id) }
        return read(id, owner)
    }

    /** Une photo nouvelle se relit, comme un texte nouveau. */
    private fun Sql.again(id: UUID) {
        run("update listings set status = 'pending', submitted_at = ?, review_note = '' where id = ? and status in ('published', 'paused')", clock.now(), id)
    }

    /** Une carte muette ne doit pas empêcher d'écrire son annonce. */
    private suspend fun found(point: Point): Spot? = try {
        places.describe(point)
    } catch (_: MapsUnavailable) {
        null
    }

    private class Old(
        val status: String, val price: Long?, val spot: Point?, val content: List<Any?>,
    ) {
        val published get() = status == "published"
        val online get() = status == "published" || status == "paused"
        fun differs(draft: Draft) = content != draft.content() || spot != draft.spot
    }

    private fun Row.old() = Old(
        text("status"), longOrNull("price"), doubleOrNull("spot_lat")?.let { Point(it, double("spot_lng")) },
        listOf(
            text("deal"), text("kind"), text("title"), text("description"), intOrNull("surface"), intOrNull("rooms"),
            intOrNull("bedrooms"), intOrNull("bathrooms"), textOrNull("papers"),
        ),
    )

    private fun Row.listing(photos: List<Photo>, reader: Member?): Listing {
        val card = card()
        val mine = reader != null && id("owner_id") == reader.id
        val advance = intOrNull("advance_months")
        val deposit = intOrNull("deposit_months")
        val fee = intOrNull("fee_months")
        val spot = doubleOrNull("spot_lat")?.let { Point(it, double("spot_lng")) }
        return Listing(
            card = card,
            description = text("description"),
            advanceMonths = advance,
            depositMonths = deposit,
            feeMonths = fee,
            moveIn = if (card.deal != "rent" || card.price == null || advance == null || deposit == null) null else card.price * (advance + deposit + (fee ?: 0)),
            bathrooms = intOrNull("bathrooms"),
            floor = intOrNull("floor"),
            features = texts("features"),
            papers = textOrNull("papers"),
            hint = text("hint"),
            // Le repère et le Plus Code disent la porte au mètre près : jamais pour une position approximative.
            landmark = if (card.exact || mine) text("landmark") else "",
            plusCode = if (card.exact || mine) text("plus_code") else "",
            photos = photos,
            owner = Owner(id("owner_id").toString(), text("owner_name"), text("owner_kind"), time("owner_since"), int("owner_count")),
            hasPhone = flag("show_phone"),
            mine = if (!mine) null else Mine(
                spot = spot,
                showPhone = flag("show_phone"),
                reviewNote = text("review_note"),
                views = int("views"),
                calls = int("calls"),
                favorites = int("favorites"),
                expiresAt = timeOrNull("expires_at"),
                missing = buildList {
                    if (photos.isEmpty()) add("photos")
                    if (spot == null) add("spot")
                    if (card.price == null) add("price")
                    if (card.surface == null && card.kind == "land") add("surface")
                    if (card.rooms == null && card.kind in LIVED_IN) add("rooms")
                    if (card.title.length < 8) add("title")
                    if (text("description").length < 30) add("description")
                    if (card.deal == "rent" && deposit == null) add("depositMonths")
                    if (card.deal == "sale" && textOrNull("papers") == null) add("papers")
                },
            ),
        )
    }

    /** Vérifie, et retire ce qui n'a pas de sens : un terrain n'a pas de chambres. */
    private fun valid(draft: Draft): Draft {
        check {
            field("deal", draft.deal in DEALS, "Location ou vente ?")
            field("kind", draft.kind in KINDS, "Choisissez le type de bien.")
            field("title", draft.title.trim().length <= 90, "90 lettres au plus.")
            field("description", draft.description.trim().length <= 4000, "4 000 lettres au plus.")
            field("price", draft.price == null || draft.price in 1_000..100_000_000_000, "Écrivez le prix en francs CFA.")
            field("advanceMonths", draft.advanceMonths == null || draft.advanceMonths in 0..24, "De 0 à 24 mois.")
            field("depositMonths", draft.depositMonths == null || draft.depositMonths in 0..24, "De 0 à 24 mois.")
            field("feeMonths", draft.feeMonths == null || draft.feeMonths in 0..6, "De 0 à 6 mois.")
            field("surface", draft.surface == null || draft.surface in 5..10_000_000, "Écrivez la surface en mètres carrés.")
            field("rooms", draft.rooms == null || draft.rooms in 1..60, "De 1 à 60 pièces.")
            field("bedrooms", draft.bedrooms == null || draft.bedrooms in 0..50, "De 0 à 50 chambres.")
            field("bathrooms", draft.bathrooms == null || draft.bathrooms in 0..50, "De 0 à 50.")
            field("floor", draft.floor == null || draft.floor in 0..60, "De 0 à 60.")
            field("features", draft.features.all { it in FEATURES }, "Équipement inconnu.")
            field("papers", draft.papers == null || draft.papers in PAPERS, "Choisissez dans la liste.")
            field("hint", draft.hint.trim().length <= 200, "200 lettres au plus.")
            field("spot", draft.spot == null || draft.spot.isValid, "Cette position n'existe pas.")
        }
        val rent = draft.deal == "rent"
        val built = draft.kind != "land"
        val lived = draft.kind in LIVED_IN
        return draft.copy(
            title = draft.title.trim(),
            description = draft.description.trim(),
            hint = draft.hint.trim(),
            advanceMonths = draft.advanceMonths.takeIf { rent },
            depositMonths = draft.depositMonths.takeIf { rent },
            feeMonths = draft.feeMonths.takeIf { rent },
            papers = draft.papers.takeIf { !rent },
            rooms = draft.rooms.takeIf { built },
            bedrooms = draft.bedrooms.takeIf { lived },
            bathrooms = draft.bathrooms.takeIf { built },
            floor = draft.floor.takeIf { built },
            furnished = draft.furnished && built,
            features = draft.features.distinct().sorted(),
        )
    }

    companion object {
        const val MAX_PHOTOS = 12
        private const val MAX_DRAFTS = 10
        private val LIVED_IN = setOf("apartment", "house")

        private fun Draft.content() = listOf(deal, kind, title, description, surface, rooms, bedrooms, bathrooms, papers)

        private val MISSING = mapOf(
            "photos" to "Ajoutez au moins une photo.",
            "spot" to "Placez le bien sur la carte.",
            "price" to "Écrivez le prix.",
            "surface" to "Écrivez la surface du terrain.",
            "rooms" to "Écrivez le nombre de pièces.",
            "title" to "Donnez un titre d'au moins 8 lettres.",
            "description" to "Décrivez le bien en quelques phrases.",
            "depositMonths" to "Écrivez la caution, en mois.",
            "papers" to "Dites quels papiers a le bien.",
        )
    }
}
