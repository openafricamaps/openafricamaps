package org.openafricamaps.estate.demo

import java.awt.BasicStroke
import java.awt.Color
import java.awt.Font
import java.awt.GradientPaint
import java.awt.Graphics2D
import java.awt.RenderingHints
import java.awt.geom.Ellipse2D
import java.awt.geom.Path2D
import java.awt.geom.Rectangle2D
import java.awt.geom.RoundRectangle2D
import java.awt.image.BufferedImage
import java.io.ByteArrayOutputStream
import javax.imageio.ImageIO
import kotlin.random.Random

/**
 * Des façades et des pièces dessinées pour la démonstration. Une vraie photo
 * ferait croire à un vrai bien ; chaque image dit donc qu'elle est dessinée.
 */
class Pictures(seed: Int) {
    private val random = Random(seed)
    private val wall = WALLS[seed.mod(WALLS.size)]
    private val evening = random.nextInt(4) == 0
    private val shutter = SHUTTERS[random.nextInt(SHUTTERS.size)]

    fun facade(kind: String, floors: Int): ByteArray = picture { g ->
        sky(g)
        ground(g, GROUND)
        when (kind) {
            "land" -> land(g)
            "shop" -> shop(g)
            "office" -> tower(g, 5)
            "apartment" -> tower(g, floors.coerceIn(2, 5))
            else -> house(g, floors.coerceAtMost(1))
        }
    }

    fun room(index: Int): ByteArray = picture { g -> interior(g, index) }

    // ── Dehors ──────────────────────────────────────────────────────────────

    private fun sky(g: Graphics2D) {
        g.paint = if (evening) GradientPaint(0f, 0f, c("#C9836B"), 0f, 620f, c("#F0D3A8")) else GradientPaint(0f, 0f, c("#9FC1C9"), 0f, 620f, c("#E4E9DC"))
        g.fillRect(0, 0, W, H)
        g.color = c(if (evening) "#F6E3B8" else "#F4F1DF")
        g.fill(Ellipse2D.Double(820.0 + random.nextInt(160), if (evening) 330.0 else 90.0, 110.0, 110.0))
        // Les toits du quartier, au loin.
        g.color = c(if (evening) "#B98A6A" else "#C3C6B2")
        var x = -20.0
        while (x < W) {
            val width = 90.0 + random.nextInt(130)
            val height = 40.0 + random.nextInt(90)
            g.fill(Rectangle2D.Double(x, GROUND - height, width, height))
            x += width + random.nextInt(30)
        }
    }

    private fun ground(g: Graphics2D, top: Double) {
        g.color = c(if (evening) "#A9694A" else "#C58E67")
        g.fill(Rectangle2D.Double(0.0, top, W.toDouble(), H - top))
        g.color = c(if (evening) "#9A5C40" else "#B87F5A")
        repeat(26) { g.fill(RoundRectangle2D.Double(random.nextInt(W).toDouble(), top + 20 + random.nextInt(200), 30.0 + random.nextInt(90), 4.0, 4.0, 4.0)) }
    }

    private fun house(g: Graphics2D, floors: Int) {
        val left = 210.0
        val width = 640.0
        val height = 270.0 + floors * 190
        val top = GROUND - height
        g.color = c(wall)
        g.fill(Rectangle2D.Double(left, top, width, height))
        shade(g, left + width - 150, top, 150.0, height)
        // L'acrotère à merlons des maisons du fleuve.
        g.color = c(wall)
        var x = left
        while (x < left + width - 20) {
            g.fill(RoundRectangle2D.Double(x, top - 26, 40.0, 52.0, 18.0, 18.0))
            x += 75
        }
        beams(g, left + 40, top + 34, width - 80)
        if (floors > 0) {
            window(g, left + 70, top + 78, 110.0, 96.0)
            window(g, left + 270, top + 78, 110.0, 96.0)
            window(g, left + 470, top + 78, 110.0, 96.0)
            g.color = c("#F1E9DA")
            g.fill(Rectangle2D.Double(left - 14, GROUND - 268, width + 28, 14.0))
        }
        arch(g, left + 270, GROUND - 210, 120.0, 210.0)
        window(g, left + 80, GROUND - 180, 120.0, 100.0)
        window(g, left + 460, GROUND - 180, 120.0, 100.0)
        tree(g, 950.0, GROUND + 10, 1.0)
        yard(g, 0.0, 190.0)
        yard(g, 880.0, W - 880.0)
    }

    private fun tower(g: Graphics2D, floors: Int) {
        val left = 260.0
        val width = 560.0
        val each = 104.0
        val top = GROUND - floors * each - 40
        tree(g, 170.0, GROUND + 6, 0.9)
        g.color = c(wall)
        g.fill(Rectangle2D.Double(left, top, width, GROUND - top))
        shade(g, left + width - 130, top, 130.0, GROUND - top)
        g.color = c("#F1E9DA")
        g.fill(Rectangle2D.Double(left - 16, top - 12, width + 32, 18.0))
        // Le château d'eau sur la terrasse.
        g.color = c("#2F3A33")
        g.fill(RoundRectangle2D.Double(left + 380, top - 78, 84.0, 66.0, 14.0, 14.0))
        for (floor in 0 until floors) {
            val y = top + 30 + floor * each
            if (floor == floors - 1) {
                arch(g, left + 225, GROUND - 118, 110.0, 118.0)
                window(g, left + 50, y + 14, 110.0, 62.0)
                window(g, left + 400, y + 14, 110.0, 62.0)
            } else {
                for (column in 0..3) window(g, left + 40 + column * 128, y, 88.0, 58.0)
                balcony(g, left + 30, y + 58, 236.0)
                balcony(g, left + 292, y + 58, 236.0)
            }
        }
        tree(g, 960.0, GROUND + 18, 1.15)
    }

    private fun shop(g: Graphics2D) {
        val left = 180.0
        val width = 760.0
        val top = GROUND - 330
        g.color = c(wall)
        g.fill(Rectangle2D.Double(left, top, width, 330.0))
        beams(g, left + 40, top + 26, width - 80)
        for (door in 0..2) {
            val x = left + 46 + door * 232
            g.color = c(if (door == 1) "#3B2C22" else shutter)
            g.fill(Rectangle2D.Double(x, GROUND - 214, 196.0, 214.0))
            if (door == 1) {
                g.color = c("#E9D9B5")
                for (shelf in 0..2) g.fill(Rectangle2D.Double(x + 16, GROUND - 178.0 + shelf * 54, 164.0, 8.0))
            } else {
                g.color = Color(0, 0, 0, 34)
                for (line in 0..12) g.fill(Rectangle2D.Double(x, GROUND - 206.0 + line * 16, 196.0, 3.0))
            }
            for (stripe in 0..6) {
                g.color = c(if (stripe % 2 == 0) "#F3EBDC" else shutter)
                val awning = Path2D.Double()
                awning.moveTo(x - 10 + stripe * 31, GROUND - 250)
                awning.lineTo(x + 21 + stripe * 31, GROUND - 250)
                awning.lineTo(x + 25 + stripe * 31, GROUND - 200)
                awning.lineTo(x - 6 + stripe * 31, GROUND - 200)
                awning.closePath()
                g.fill(awning)
            }
        }
        tree(g, 1050.0, GROUND + 14, 0.95)
    }

    private fun land(g: Graphics2D) {
        tree(g, 190.0, GROUND + 4, 1.1)
        tree(g, 1010.0, GROUND - 6, 0.7)
        val plot = Path2D.Double()
        plot.moveTo(250.0, GROUND + 26)
        plot.lineTo(930.0, GROUND + 26)
        plot.lineTo(1120.0, H - 60.0)
        plot.lineTo(90.0, H - 60.0)
        plot.closePath()
        g.color = c(if (evening) "#B87652" else "#D6A47C")
        g.fill(plot)
        g.color = c("#F3EBDC")
        g.stroke = BasicStroke(5f, BasicStroke.CAP_ROUND, BasicStroke.JOIN_ROUND, 1f, floatArrayOf(22f, 16f), 0f)
        g.draw(plot)
        // Les quatre bornes.
        for ((x, y) in listOf(250.0 to GROUND + 26, 930.0 to GROUND + 26, 1120.0 to H - 60.0, 90.0 to H - 60.0)) {
            g.color = c("#EDE4D3")
            g.fill(Rectangle2D.Double(x - 13, y - 42, 26.0, 48.0))
            g.color = c("#8E3B22")
            g.fill(Rectangle2D.Double(x - 13, y - 42, 26.0, 12.0))
        }
    }

    // ── Dedans ──────────────────────────────────────────────────────────────

    private fun interior(g: Graphics2D, index: Int) {
        g.color = c(if (index % 2 == 0) "#EFE8DA" else "#E3E4D3")
        g.fillRect(0, 0, W, H)
        g.color = c(if (index % 2 == 0) "#DDD2BE" else "#CFD2BB")
        val side = Path2D.Double()
        side.moveTo(0.0, 0.0)
        side.lineTo(210.0, 110.0)
        side.lineTo(210.0, 640.0)
        side.lineTo(0.0, 800.0)
        side.closePath()
        g.fill(side)
        // Le carrelage, en perspective.
        val floor = Path2D.Double()
        floor.moveTo(210.0, 640.0)
        floor.lineTo(W.toDouble(), 640.0)
        floor.lineTo(W.toDouble(), H.toDouble())
        floor.lineTo(0.0, H.toDouble())
        floor.lineTo(0.0, 800.0)
        floor.closePath()
        g.color = c("#C9A184")
        g.fill(floor)
        g.color = c("#B88C6E")
        g.stroke = BasicStroke(3f)
        for (y in listOf(680.0, 735.0, 810.0)) g.draw(java.awt.geom.Line2D.Double(0.0, y, W.toDouble(), y))
        for (x in 0..9) g.draw(java.awt.geom.Line2D.Double(300.0 + x * 100, 640.0, 60.0 + x * 160, H.toDouble()))
        // La fenêtre et la lumière qu'elle pose au sol.
        val x = 470.0 + index * 90
        g.color = c("#F7F3E8")
        g.fill(Rectangle2D.Double(x - 14, 176.0, 288.0, 268.0))
        g.paint = GradientPaint(0f, 190f, c("#A9CBCB"), 0f, 430f, c("#DDE6CF"))
        g.fill(Rectangle2D.Double(x, 190.0, 260.0, 240.0))
        g.color = c("#66763F")
        g.fill(Ellipse2D.Double(x + 130, 300.0, 170.0, 130.0).also { g.clip = Rectangle2D.Double(x, 190.0, 260.0, 240.0) })
        g.clip = null
        g.color = c("#F7F3E8")
        g.fill(Rectangle2D.Double(x + 125, 190.0, 10.0, 240.0))
        g.color = c(shutter)
        g.fill(Rectangle2D.Double(x - 108, 176.0, 94.0, 268.0))
        g.fill(Rectangle2D.Double(x + 274, 176.0, 94.0, 268.0))
        g.color = Color(255, 246, 214, 90)
        val light = Path2D.Double()
        light.moveTo(x - 60, 700.0)
        light.lineTo(x + 180, 700.0)
        light.lineTo(x + 110, H.toDouble())
        light.lineTo(x - 210, H.toDouble())
        light.closePath()
        g.fill(light)
        if (index % 2 == 0) {
            // Le ventilateur.
            g.color = c("#5B5346")
            g.fill(Rectangle2D.Double(330.0, 0.0, 8.0, 70.0))
            for (blade in 0..2) g.fill(RoundRectangle2D.Double(200.0 + blade * 92, 64.0 + (blade % 2) * 10, 84.0, 12.0, 8.0, 8.0))
        } else {
            // Le lit et son pagne.
            g.color = c("#7A4A30")
            g.fill(Rectangle2D.Double(250.0, 520.0, 20.0, 190.0))
            g.color = c("#F1E9DA")
            g.fill(RoundRectangle2D.Double(262.0, 590.0, 420.0, 110.0, 24.0, 24.0))
            g.color = c(wall)
            for (band in 0..3) g.fill(Rectangle2D.Double(420.0 + band * 62, 590.0, 34.0, 110.0))
        }
    }

    // ── Détails ─────────────────────────────────────────────────────────────

    private fun shade(g: Graphics2D, x: Double, y: Double, width: Double, height: Double) {
        g.color = Color(40, 20, 10, 28)
        g.fill(Rectangle2D.Double(x, y, width, height))
    }

    /** Les toron, ces bois qui sortent des murs de banco. */
    private fun beams(g: Graphics2D, x: Double, y: Double, width: Double) {
        var at = x
        while (at < x + width) {
            g.color = c("#5A3420")
            g.fill(RoundRectangle2D.Double(at, y, 12.0, 26.0, 6.0, 6.0))
            at += 58
        }
    }

    private fun window(g: Graphics2D, x: Double, y: Double, width: Double, height: Double) {
        g.color = c("#F1E9DA")
        g.fill(Rectangle2D.Double(x - 7, y - 7, width + 14, height + 14))
        g.color = c(if (evening && random.nextBoolean()) "#F2C878" else "#34423F")
        g.fill(Rectangle2D.Double(x, y, width, height))
        g.color = c(shutter)
        g.fill(Rectangle2D.Double(x, y, width * 0.24, height))
        g.fill(Rectangle2D.Double(x + width * 0.76, y, width * 0.24, height))
    }

    private fun balcony(g: Graphics2D, x: Double, y: Double, width: Double) {
        g.color = c("#F1E9DA")
        g.fill(Rectangle2D.Double(x, y + 18, width, 10.0))
        g.color = c("#3E3A30")
        var at = x + 4
        while (at < x + width) {
            g.fill(Rectangle2D.Double(at, y - 8, 3.0, 28.0))
            at += 14
        }
        g.fill(Rectangle2D.Double(x, y - 10, width, 4.0))
    }

    private fun arch(g: Graphics2D, x: Double, y: Double, width: Double, height: Double) {
        g.color = c("#F1E9DA")
        g.fill(RoundRectangle2D.Double(x - 12, y - 12, width + 24, height + 12 + width / 2, width + 24, width + 24).also { g.clip = Rectangle2D.Double(0.0, 0.0, W.toDouble(), y + height) })
        g.color = c("#6B3A22")
        g.fill(RoundRectangle2D.Double(x, y, width, height + width / 2, width, width))
        g.color = c("#C9A14A")
        for (row in 0..2) for (column in 0..1) g.fill(Ellipse2D.Double(x + width * (0.28 + column * 0.38), y + height * (0.36 + row * 0.2), 7.0, 7.0))
        g.clip = null
    }

    private fun yard(g: Graphics2D, x: Double, width: Double) {
        g.color = c(wall).darker()
        g.fill(Rectangle2D.Double(x, GROUND - 92, width, 96.0))
        g.color = c("#F1E9DA")
        g.fill(Rectangle2D.Double(x, GROUND - 100, width, 10.0))
    }

    private fun tree(g: Graphics2D, x: Double, base: Double, size: Double) {
        g.color = c("#5E3E28")
        g.fill(RoundRectangle2D.Double(x - 11 * size, base - 190 * size, 22 * size, 190 * size, 10.0, 10.0))
        for ((dx, dy, r) in listOf(Triple(-70, -250, 78), Triple(0, -300, 96), Triple(66, -246, 80), Triple(-10, -220, 84))) {
            g.color = c(if (dy == -300) "#6F7F43" else "#5B6B35")
            g.fill(Ellipse2D.Double(x + (dx - r) * size, base + (dy - r * 0.8) * size, r * 2 * size, r * 1.6 * size))
        }
    }

    private fun picture(draw: (Graphics2D) -> Unit): ByteArray {
        val image = BufferedImage(W, H, BufferedImage.TYPE_INT_RGB)
        val g = image.createGraphics()
        g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON)
        g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON)
        draw(g)
        g.color = Color(35, 32, 24, 215)
        g.fill(RoundRectangle2D.Double(28.0, H - 78.0, 318.0, 50.0, 10.0, 10.0))
        g.color = c("#F5F1E4")
        g.font = Font(Font.SANS_SERIF, Font.BOLD, 23)
        g.drawString("Démo : image dessinée", 48, H - 45)
        g.dispose()
        return ByteArrayOutputStream().also { ImageIO.write(image, "png", it) }.toByteArray()
    }

    private companion object {
        const val W = 1200
        const val H = 900
        const val GROUND = 660.0
        val WALLS = listOf("#C4774D", "#D9B48C", "#A85A3A", "#E2D2B4", "#B98B62", "#CFA27A", "#8F9A6B")
        val SHUTTERS = listOf("#4F6B5C", "#7C3B2A", "#3F5E73", "#5B6B35", "#A8842F")
        fun c(hex: String): Color = Color.decode(hex)
    }
}
