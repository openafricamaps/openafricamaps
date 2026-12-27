package org.openafricamaps.estate.maps

import android.graphics.PointF
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import io.github.openafricamaps.GeoPoint
import io.github.openafricamaps.GeoPolygon
import io.github.openafricamaps.OamApiException
import io.github.openafricamaps.OamClient
import io.github.openafricamaps.android.OamLine
import io.github.openafricamaps.android.OamMap
import io.github.openafricamaps.android.OamMapController
import io.github.openafricamaps.android.OamMapTheme
import io.github.openafricamaps.android.OamMarker
import io.github.openafricamaps.android.OamSearchField
import io.github.openafricamaps.android.OamZone
import java.io.IOException
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.roundToInt
import kotlin.math.sin
import org.openafricamaps.estate.data.OwnPlace
import org.openafricamaps.estate.data.Point
import org.openafricamaps.estate.data.Zone
import org.openafricamaps.estate.ui.parts.Label
import org.openafricamaps.estate.ui.theme.Estate
import org.openafricamaps.estate.ui.theme.Sax
import org.openafricamaps.estate.ui.theme.SaxIcon

/** Bamako, quand on ne sait rien d'autre. */
val BAMAKO = Point(12.6300, -7.9950)

data class Mark(val id: String, val point: Point, val label: String? = null, val strong: Boolean = false)

/** Une surface à montrer : le contour d'une recherche, ou le cercle d'un bien. */
data class Shape(val id: String, val outline: List<Point>, val holes: List<List<Point>> = emptyList())

fun Zone.shapes(): List<Shape> = polygons.mapIndexed { index, rings ->
    val points = rings.map { ring -> ring.map { (longitude, latitude) -> Point(latitude, longitude) } }
    Shape("$id-$index", points.first(), points.drop(1))
}

/** Le cercle où se trouve un bien dont la position est approximative. */
fun circle(center: Point, meters: Double = 350.0) = Shape(
    "circle",
    (0..48).map { step ->
        val angle = step / 48.0 * 2 * PI
        Point(center.latitude + meters * cos(angle) / 111_195, center.longitude + meters * sin(angle) / (111_195 * cos(center.latitude * PI / 180)))
    },
)

/** Commande la carte. Avant son premier dessin, il ne fait rien. */
@Stable
class MapHandle {
    internal var controller: OamMapController? by mutableStateOf(null)
    val ready get() = controller != null

    fun show(points: List<Point>, padding: PaddingValues = PaddingValues(56.dp)) = controller?.fit(points.map { it.geo() }, padding)
    fun moveTo(point: Point, zoom: Double = 16.0) = controller?.moveTo(point.geo(), zoom)

    /** Ouest, sud, est, nord. */
    fun visible(): List<Double>? = controller?.visibleBounds()?.let { listOf(it.west, it.south, it.east, it.north) }

    fun center(): Point? = controller?.visibleBounds()?.center?.let { Point(it.latitude, it.longitude) }

    /** Le lieu sous un doigt. Le SDK n'a pas cette conversion : on la demande à MapLibre. */
    fun under(finger: Offset): Point? = controller?.maplibre?.projection?.fromScreenLocation(PointF(finger.x, finger.y))?.let { Point(it.latitude, it.longitude) }

    /** Le SDK dit que la carte bouge, pas qu'elle s'arrête : on l'apprend de MapLibre. */
    internal fun onRest(action: () -> Unit) = controller?.maplibre?.addOnCameraIdleListener(action)
}

/** La carte d'OpenAfricaMaps, aux couleurs de l'application. Avec [OamGuide], le seul fichier qui connaît le SDK. */
@Composable
fun EstateMap(
    client: OamClient,
    handle: MapHandle,
    modifier: Modifier = Modifier,
    center: Point = BAMAKO,
    zoom: Double = 12.0,
    marks: List<Mark> = emptyList(),
    shapes: List<Shape> = emptyList(),
    line: List<Point> = emptyList(),
    me: Point? = null,
    onMark: ((String) -> Unit)? = null,
    onTap: (Point) -> Unit = {},
    onMoved: () -> Unit = {},
    onRest: () -> Unit = {},
    onReady: () -> Unit = {},
) {
    val colors = Estate.colors
    OamMap(
        client = client,
        center = center.geo(),
        modifier = modifier,
        zoom = zoom,
        theme = if (colors.dark) OamMapTheme.DARK else OamMapTheme.LIGHT,
        lang = "fr",
        markers = marks.map { OamMarker(it.id, it.point.geo(), it.label, if (it.strong) colors.banco else colors.olive, if (it.strong) 11f else 7f) },
        lines = if (line.size > 1) listOf(OamLine("trip", line.map { it.geo() }, colors.banco, 5f)) else emptyList(),
        zones = shapes.map { OamZone(it.id, GeoPolygon(it.outline.map { p -> p.geo() }, it.holes.map { ring -> ring.map { p -> p.geo() } }), colors.olive, if (colors.dark) 0.22f else 0.14f) },
        position = me?.geo(),
        positionColor = Color(0xFF2563EB),
        onReady = { controller ->
            handle.controller = controller
            handle.onRest(onRest)
            onReady()
        },
        onTap = { onTap(Point(it.latitude, it.longitude)) },
        onMarkerTap = onMark?.let { tapped -> { tapped(it.id) } },
        onUserMove = onMoved,
    )
}

/** Chercher un lieu ou une adresse : le champ du SDK, avec nos icônes. */
@Composable
fun PlaceField(client: OamClient, label: String, onPlace: (OwnPlace) -> Unit, modifier: Modifier = Modifier, near: Point = BAMAKO, state: TextFieldState = rememberTextFieldState()) {
    var problem by remember { mutableStateOf<String?>(null) }
    androidx.compose.foundation.layout.Column(modifier) {
        OamSearchField(
            client = client,
            onSelected = {
                problem = null
                onPlace(OwnPlace(it.name, Point(it.point.latitude, it.point.longitude), it.detail.orEmpty()))
            },
            state = state,
            near = near.geo(),
            country = "ml",
            lang = "fr",
            label = { Label(label) },
            leadingIcon = { SaxIcon(Sax.SearchNormal1, null) },
            onError = { problem = if (it is IOException) "La recherche d'adresses attend le réseau." else "La recherche d'adresses ne répond pas." },
        )
        problem?.let { Label(it, color = Estate.colors.stop) }
    }
}

/** Ce qu'on apprend d'un point. */
data class Described(val locality: String?, val address: String)

/** Les questions que le téléphone pose directement à OpenAfricaMaps, avec la clé publique. */
interface Guide {
    /** Null si la carte ne répond pas : la position suffit, le quartier viendra du serveur. */
    suspend fun describe(point: Point): Described?
}

class OamGuide(private val client: OamClient) : Guide {
    override suspend fun describe(point: Point): Described? = try {
        val found = client.reverse(point.geo(), lang = "fr").data
        Described(found.locality?.name, found.humanAddress)
    } catch (_: OamApiException) {
        null
    } catch (_: IOException) {
        null
    }
}

fun metersBetween(a: Point, b: Point) = io.github.openafricamaps.distanceMeters(a.geo(), b.geo()).roundToInt()

private fun Point.geo() = GeoPoint(latitude, longitude)
