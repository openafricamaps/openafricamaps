package org.openafricamaps.estate

import android.app.Application
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.util.Base64
import android.net.Uri
import androidx.activity.compose.LocalActivityResultRegistryOwner
import androidx.activity.result.ActivityResultRegistry
import androidx.activity.result.ActivityResultRegistryOwner
import androidx.activity.result.contract.ActivityResultContract
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.remember
import androidx.core.app.ActivityOptionsCompat
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalInspectionMode
import androidx.compose.ui.platform.ViewRootForTest
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.SemanticsNodeInteraction
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isRoot
import androidx.compose.ui.test.junit4.ComposeContentTestRule
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.unit.Density
import androidx.core.graphics.withTranslation
import coil3.ColorImage
import coil3.annotation.ExperimentalCoilApi
import coil3.asImage
import coil3.compose.AsyncImagePreviewHandler
import coil3.compose.LocalAsyncImagePreviewHandler
import java.io.File
import java.net.URI
import org.openafricamaps.estate.data.Point
import org.openafricamaps.estate.data.Vault
import org.openafricamaps.estate.maps.Described
import org.openafricamaps.estate.maps.Guide

/** Sans le Graph de l'application : chaque test apporte le sien. */
class PaperApp : Application()

/** Robolectric n'a pas la puce du téléphone. */
object PaperVault : Vault {
    override fun close(text: String): String = Base64.encodeToString(text.reversed().toByteArray(), Base64.NO_WRAP)
    override fun open(closed: String): String? = runCatching { String(Base64.decode(closed, Base64.NO_WRAP)).reversed() }.getOrNull()
}

class PaperGuide(var answer: Described? = Described("Hippodrome", "À 40 m au nord de la pharmacie, Hippodrome, Bamako")) : Guide {
    override suspend fun describe(point: Point) = answer
}

fun paperGraph(context: Context, api: String) = Graph(context, api, "http://127.0.0.1:9/v1", "", PaperVault, PaperGuide())

@OptIn(ExperimentalCoilApi::class)
/** L'application entière. La carte est une surface vide : son moteur natif ne tourne que sur un téléphone. */
fun ComposeContentTestRule.show(graph: Graph, textScale: Float = 1f, picked: List<Uri> = emptyList()) = setContent {
    val density = LocalDensity.current
    CompositionLocalProvider(
        LocalInspectionMode provides true,
        LocalActivityResultRegistryOwner provides remember { Picker(picked) },
        LocalDensity provides Density(density.density, textScale),
        LocalAsyncImagePreviewHandler provides AsyncImagePreviewHandler { request ->
            val address = request.data.toString()
            // Les vraies photos seulement quand on dessine les écrans pour les regarder.
            val bytes = if (System.getProperty("shots") == null) null else runCatching { URI(address).toURL().openStream().use { it.readBytes() } }.getOrNull()
            bytes?.let { BitmapFactory.decodeByteArray(it, 0, it.size) }?.asImage() ?: ColorImage(0xFFB9BDA6.toInt())
        },
    ) { EstateRoot(graph) }
}

/** Répond à la place de la galerie du téléphone. */
private class Picker(private val photos: List<Uri>) : ActivityResultRegistryOwner {
    override val activityResultRegistry = object : ActivityResultRegistry() {
        override fun <I, O> onLaunch(requestCode: Int, contract: ActivityResultContract<I, O>, input: I, options: ActivityOptionsCompat?) {
            if (contract is ActivityResultContracts.PickMultipleVisualMedia) dispatchResult(requestCode, photos)
        }
    }
}

/** Dessine l'écran et les feuillets posés dessus, pour les regarder. */
fun ComposeContentTestRule.shot(name: String) {
    val folder = System.getProperty("shots") ?: return
    waitForIdle()
    val windows = onAllNodes(isRoot()).fetchSemanticsNodes().mapNotNull { (it.root as? ViewRootForTest)?.view?.rootView }.distinct()
    runOnUiThread {
        val image = Bitmap.createBitmap(windows.first().width, windows.first().height, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(image)
        windows.forEachIndexed { index, window ->
            if (index > 0) canvas.drawColor(0x66000000)
            val at = IntArray(2).also(window::getLocationOnScreen)
            canvas.withTranslation(at[0].toFloat(), at[1].toFloat()) { window.draw(this) }
        }
        File(folder).mkdirs()
        File(folder, "$name.png").outputStream().use { image.compress(Bitmap.CompressFormat.PNG, 100, it) }
    }
}

fun ComposeContentTestRule.see(text: String, within: Long = 10_000): SemanticsNodeInteraction {
    val matcher = hasText(text, substring = true) or hasContentDescription(text, substring = true)
    try {
        waitUntil(within) { onAllNodes(matcher).fetchSemanticsNodes().isNotEmpty() }
    } catch (error: Throwable) {
        throw AssertionError("« $text » n'est pas à l'écran. On y lit : ${words()}", error)
    }
    return onAllNodes(matcher)[0]
}

fun ComposeContentTestRule.gone(text: String) = waitUntil(10_000) { onAllNodes(hasText(text, substring = true)).fetchSemanticsNodes().isEmpty() }

/** Touche ce qui porte ces mots, en faisant défiler s'il le faut. */
fun ComposeContentTestRule.tap(text: String) {
    val clickable = SemanticsMatcher("se touche") { SemanticsActions.OnClick in it.config }
    val matcher = clickable and (hasText(text) or hasContentDescription(text))
    try {
        waitUntil(10_000) { onAllNodes(matcher).fetchSemanticsNodes().isNotEmpty() }
    } catch (error: Throwable) {
        throw AssertionError("Rien à toucher sous « $text ». On lit : ${words()}", error)
    }
    val node = onAllNodes(matcher)[0]
    runCatching { node.performScrollTo() }
    node.performClick()
    waitForIdle()
}

/** Touche une ligne ou une carte dont ces mots sont une partie. */
fun ComposeContentTestRule.tapText(text: String) {
    see(text)
    onAllNodes(hasText(text, substring = true))[0].performClick()
    waitForIdle()
}

fun ComposeContentTestRule.words(): String = onAllNodes(SemanticsMatcher("tout") { true }).fetchSemanticsNodes(false)
    .flatMap { node -> node.config.getOrElseNullable(SemanticsProperties.Text) { null }.orEmpty().map { it.text } + node.config.getOrElseNullable(SemanticsProperties.ContentDescription) { null }.orEmpty() }
    .joinToString(" | ")
