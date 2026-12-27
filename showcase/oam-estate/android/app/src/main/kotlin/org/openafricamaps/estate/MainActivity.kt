package org.openafricamaps.estate

import android.app.Application
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import coil3.ImageLoader
import coil3.PlatformContext
import coil3.SingletonImageLoader
import coil3.network.okhttp.OkHttpNetworkFetcherFactory
import coil3.request.crossfade

class EstateApp : Application(), SingletonImageLoader.Factory {
    val graph by lazy { Graph(this) }

    /** Les photos gardent leur nom pour toujours : le cache du téléphone suffit après la première fois. */
    override fun newImageLoader(context: PlatformContext) = ImageLoader.Builder(context)
        .components { add(OkHttpNetworkFetcherFactory({ graph.http })) }
        .crossfade(180)
        .build()
}

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        setContent { EstateRoot((application as EstateApp).graph) }
    }
}
