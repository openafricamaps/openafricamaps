package io.github.openafricamaps.android

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.ListItem
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import io.github.openafricamaps.Place
import java.util.Locale
import kotlin.math.roundToInt

/**
 * A list of places: name, category or address, distance, open or closed.
 *
 * @param openLabel shown only when the opening hours are known, as [closedLabel].
 * @param scrollable set it to false inside something that already scrolls.
 */
@Composable
public fun OamPlacesList(
    places: List<Place>,
    modifier: Modifier = Modifier,
    onClick: ((Place) -> Unit)? = null,
    openLabel: String = "Open",
    closedLabel: String = "Closed",
    scrollable: Boolean = true,
    state: LazyListState = rememberLazyListState(),
    contentPadding: PaddingValues = PaddingValues(0.dp),
) {
    if (scrollable) {
        LazyColumn(modifier, state, contentPadding) {
            itemsIndexed(places) { index, place -> PlaceItem(place, index > 0, onClick, openLabel, closedLabel) }
        }
    } else {
        Column(modifier.padding(contentPadding)) {
            places.forEachIndexed { index, place -> PlaceItem(place, index > 0, onClick, openLabel, closedLabel) }
        }
    }
}

@Composable
private fun PlaceItem(
    place: Place,
    divided: Boolean,
    onClick: ((Place) -> Unit)?,
    openLabel: String,
    closedLabel: String,
) {
    val details = listOfNotNull(
        place.category?.name,
        place.address ?: place.geo.locality?.name,
        place.isOpenNow?.let { if (it) openLabel else closedLabel },
    )
    Column {
        if (divided) HorizontalDivider()
        ListItem(
            headlineContent = { Text(place.name) },
            supportingContent = if (details.isEmpty()) null else ({ Text(details.joinToString(" · ")) }),
            trailingContent = place.distanceMeters?.let { { Text(formatDistance(it)) } },
            modifier = if (onClick == null) Modifier else Modifier.clickable { onClick(place) },
        )
    }
}

/** "80 m", "1.2 km", "34 km". */
public fun formatDistance(meters: Double): String = when {
    meters < 995 -> "${(meters / 10).roundToInt() * 10} m"
    meters < 9950 -> "%.1f km".format(Locale.ROOT, meters / 1000)
    else -> "${(meters / 1000).roundToInt()} km"
}
