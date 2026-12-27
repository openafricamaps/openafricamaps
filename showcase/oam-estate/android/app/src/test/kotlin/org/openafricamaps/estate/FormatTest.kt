package org.openafricamaps.estate

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlin.time.Duration.Companion.days
import kotlin.time.Duration.Companion.hours
import kotlin.time.Duration.Companion.minutes
import org.openafricamaps.estate.data.Card
import org.openafricamaps.estate.data.Point
import org.openafricamaps.estate.data.Search
import org.openafricamaps.estate.data.Zone
import org.openafricamaps.estate.maps.circle
import org.openafricamaps.estate.maps.metersBetween
import org.openafricamaps.estate.maps.shapes
import org.openafricamaps.estate.ui.explore.listingNumber
import org.openafricamaps.estate.ui.explore.thin
import org.openafricamaps.estate.ui.facts
import org.openafricamaps.estate.ui.featuresOf
import org.openafricamaps.estate.ui.francs
import org.openafricamaps.estate.ui.meters
import org.openafricamaps.estate.ui.moveInParts
import org.openafricamaps.estate.ui.phoneText
import org.openafricamaps.estate.ui.plural
import org.openafricamaps.estate.ui.priceText
import org.openafricamaps.estate.ui.shortPrice
import org.openafricamaps.estate.ui.since
import org.openafricamaps.estate.ui.theme.BlackColors
import org.openafricamaps.estate.ui.theme.DarkColors
import org.openafricamaps.estate.ui.theme.LightColors
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance

class FormatTest {
    private fun plain(text: String) = text.replace('\u202F', ' ')

    @Test
    fun `les prix se lisent en francs`() {
        assertEquals("1 250 000 F", plain(francs(1_250_000)))
        assertEquals("150 000 F / mois", plain(card().priceText))
        assertEquals("45 000 000 F", plain(card(price = 45_000_000, deal = "sale").priceText))
        assertEquals("Prix à venir", card(price = null).priceText)
        assertEquals(listOf("235 k", "1 M", "12,5 M", "250 M"), listOf(235_000L, 1_000_000, 12_500_000, 250_400_000).map(::shortPrice))
    }

    @Test
    fun `les comptes, les distances et les durees`() {
        assertEquals(listOf("0 bien", "1 bien", "2 biens"), (0..2).map { plural(it, "bien") })
        assertEquals(listOf("350 m", "1 km", "4,3 km", "12 km"), listOf(350, 1000, 4300, 12_700).map(::meters))
        assertEquals("moins d'une heure", since(START, START + 20.minutes))
        assertEquals(listOf("5 h", "3 jours", "3 mois"), listOf(5.hours, 3.days, 100.days).map { since(START, START + it) })
        assertEquals("+223 70 00 00 01", phoneText("+22370000001"))
        assertEquals("+33612345678", phoneText("+33612345678"))
    }

    @Test
    fun `une annonce en une ligne ne dit que ce qu'elle sait`() {
        assertEquals("3 pièces, 80 m², Hamdallaye", card().facts)
        assertEquals("", Card("x", 1, deal = "sale", kind = "land", title = "").facts)
    }

    @Test
    fun `l'entree additionne avance, caution et frais`() {
        val parts = listing().moveInParts()
        assertEquals(listOf("2 mois d'avance" to 300_000L, "2 mois de caution" to 300_000L, "1 mois de frais d'agence" to 150_000L), parts)
        assertEquals(listing().moveIn, parts.sumOf { it.second })
        assertTrue(listing(card(price = null)).moveInParts().isEmpty())
    }

    @Test
    fun `la recherche n'envoie que ce qui filtre`() {
        assertEquals(listOf("deal" to "rent"), Search().parameters())
        val full = Search(kinds = setOf("house", "apartment"), priceMax = 200_000, rooms = 3, features = setOf("water"), titled = true, box = listOf(-8.1, 12.5, -7.9, 12.7))
        assertEquals(
            listOf("deal" to "rent", "kind" to "apartment,house", "priceMax" to "200000", "rooms" to "3", "features" to "water", "box" to "-8.1,12.5,-7.9,12.7"),
            full.parameters(),
        )
        assertTrue("titled" to "true" in full.copy(deal = "sale").parameters())
        assertEquals("locality" to "l1", full.copy(zone = Zone("l1", "locality", "Hamdallaye")).parameters().last())
        assertEquals("zone" to "z1", full.copy(zone = Zone("z1", "travel", "20 min")).parameters().last())
        assertEquals(5, full.filters)
        assertEquals(0, full.cleared().filters)
        assertEquals(full.box, full.cleared().box)
    }

    @Test
    fun `un numero de plaque se reconnait`() {
        assertEquals(listOf(1042, 1042, 1042), listOf("1042", "n° 1042", " N°1042 ").map(::listingNumber))
        for (other in listOf("ACI 2000", "10", "rue 14", "")) assertNull(listingNumber(other))
    }

    @Test
    fun `un trait garde sa forme avec moins de points`() {
        val line = (0 until 1000).toList()
        assertEquals(300, thin(line, 300).size)
        assertEquals(0, thin(line, 300).first())
        assertTrue(thin(line, 300).last() > 990)
        assertEquals(line.take(5), thin(line.take(5), 300))
    }

    @Test
    fun `les contours passent de longitude, latitude a des points`() {
        val zone = Zone("z", "drawn", "Ma zone", listOf(listOf(listOf(listOf(-8.0, 12.6), listOf(-7.9, 12.6), listOf(-7.9, 12.7)), listOf(listOf(-7.95, 12.62)))))
        val shape = zone.shapes().single()
        assertEquals(Point(12.6, -8.0), shape.outline.first())
        assertEquals(1, shape.holes.size)
        val center = Point(12.63, -8.02)
        for (point in circle(center, 350.0).outline) assertTrue(metersBetween(center, point) in 345..355)
    }

    @Test
    fun `un terrain n'a pas de climatisation`() {
        assertTrue(featuresOf("land").none { it.key == "air_conditioning" })
        assertEquals(16, featuresOf("house").size)
    }

    @Test
    fun `chaque texte se lit sur son fond, dans les trois themes`() {
        fun contrast(a: Color, b: Color): Float = (maxOf(a.luminance(), b.luminance()) + 0.05f) / (minOf(a.luminance(), b.luminance()) + 0.05f)
        for ((name, theme) in listOf("clair" to LightColors, "sombre" to DarkColors, "noir" to BlackColors)) with(theme) {
            val texts = listOf(ink to ground, ink to surface, ink to sunk, soft to ground, soft to surface, olive to ground, olive to surface, olive to oliveWash, oliveInk to olive, plateInk to plate, banco to ground, banco to bancoWash, stop to ground, stop to stopWash, stopInk to stop, ink to oliveWash, ink to bancoWash, ground to banco)
            texts.forEachIndexed { index, (front, back) -> assertTrue(contrast(front, back) >= 4.5f, "$name, paire $index : ${contrast(front, back)}") }
            assertTrue(contrast(field, surface) >= 3f && contrast(field, ground) >= 3f, "$name, bord d'un champ")
        }
    }
}
