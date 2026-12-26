package io.github.openafricamaps.adapters

import io.github.openafricamaps.GeoPoint
import io.github.openafricamaps.GeocodeResult

/** Google and Mapbox results always have a position; ours may not. */
internal inline fun <T> List<GeocodeResult>.located(read: (GeocodeResult, GeoPoint) -> T): List<T> =
    mapNotNull { item -> item.location?.let { read(item, it) } }

/** "pt-BR" → "pt": the API takes languages without a region. */
internal fun baseLanguage(tag: String?): String? =
    tag?.split('-', '_')?.first()?.lowercase()?.ifEmpty { null }
