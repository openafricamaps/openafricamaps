package org.openafricamaps.estate.maps

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.Composable
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.platform.LocalContext
import androidx.core.content.ContextCompat
import androidx.core.location.LocationManagerCompat
import kotlin.coroutines.resume
import kotlin.time.Duration.Companion.seconds
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withTimeoutOrNull
import org.openafricamaps.estate.data.Point

private val PERMISSIONS = arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)

sealed interface Found {
    data class Here(val point: Point) : Found
    data object Refused : Found
    data object Unknown : Found
}

/** Rend une action « où suis-je » : elle demande la permission au premier usage, et seulement là. */
@Composable
fun rememberWhereAmI(onFound: (Found) -> Unit): () -> Unit {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    fun look() = scope.launch { onFound(position(context)?.let { Found.Here(it) } ?: Found.Unknown) }
    val ask = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { answers ->
        if (answers.values.any { it }) look() else onFound(Found.Refused)
    }
    return { if (allowed(context)) look() else ask.launch(PERMISSIONS) }
}

private fun allowed(context: Context) = PERMISSIONS.any { ContextCompat.checkSelfPermission(context, it) == PackageManager.PERMISSION_GRANTED }

/** Sans les services Google : beaucoup de téléphones ne les ont pas. */
@SuppressLint("MissingPermission") // Vérifiée par `allowed`.
private suspend fun position(context: Context): Point? {
    val manager = context.getSystemService(Context.LOCATION_SERVICE) as LocationManager
    val sources = listOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER).filter { it in manager.allProviders && manager.isProviderEnabled(it) }
    val fresh = withTimeoutOrNull(12.seconds) {
        sources.reversed().firstNotNullOfOrNull { source ->
            suspendCancellableCoroutine<Location?> { waiting ->
                LocationManagerCompat.getCurrentLocation(manager, source, null as android.os.CancellationSignal?, ContextCompat.getMainExecutor(context)) { if (waiting.isActive) waiting.resume(it) }
            }
        }
    }
    val location = fresh ?: sources.firstNotNullOfOrNull { manager.getLastKnownLocation(it) }
    return location?.let { Point(it.latitude, it.longitude) }
}
