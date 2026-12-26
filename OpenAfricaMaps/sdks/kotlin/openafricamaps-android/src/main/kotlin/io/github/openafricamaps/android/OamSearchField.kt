package io.github.openafricamaps.android

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExposedDropdownMenuAnchorType
import androidx.compose.material3.ExposedDropdownMenuBox
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import io.github.openafricamaps.GeoPoint
import io.github.openafricamaps.GeocodeResult
import io.github.openafricamaps.OamApiException
import io.github.openafricamaps.OamClient
import java.io.IOException
import kotlin.time.Duration
import kotlin.time.Duration.Companion.milliseconds
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.collectLatest

/** What the user picks in an [OamSearchField]. */
public data class OamSuggestion(
    val name: String,
    val point: GeoPoint,
    val id: String? = null,
    /** Tells apart places of the same name: "Hamdallaye, Bamako". */
    val detail: String? = null,
) {
    val label: String get() = if (detail.isNullOrEmpty()) name else "$name, $detail"
}

/**
 * A text field that suggests addresses and places while the user types. It
 * follows the `MaterialTheme` of your app.
 *
 * @param state what is written, to read it or to clear it.
 * @param near closer results first.
 * @param worldwide also search outside the default country.
 * @param fallback answers when the API cannot be reached: `area::suggest`, see [OfflineArea.suggest].
 * @param onError called when a search fails and there is no [fallback]: an [OamApiException] or an [IOException].
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
public fun OamSearchField(
    client: OamClient,
    onSelected: (OamSuggestion) -> Unit,
    modifier: Modifier = Modifier,
    state: TextFieldState = rememberTextFieldState(),
    near: GeoPoint? = null,
    country: String? = null,
    lang: String? = null,
    worldwide: Boolean? = null,
    limit: Int = 6,
    minChars: Int = 3,
    debounce: Duration = 250.milliseconds,
    label: (@Composable () -> Unit)? = null,
    placeholder: (@Composable () -> Unit)? = null,
    leadingIcon: (@Composable () -> Unit)? = null,
    trailingIcon: (@Composable () -> Unit)? = null,
    fallback: (suspend (text: String, near: GeoPoint?) -> List<OamSuggestion>)? = null,
    onError: (Exception) -> Unit = {},
) {
    var found by remember { mutableStateOf(emptyList<OamSuggestion>()) }
    var isOpen by remember { mutableStateOf(false) }
    var isFocused by remember { mutableStateOf(false) }
    // Not searched again, nor after a rotation of the screen.
    var chosen by rememberSaveable { mutableStateOf<String?>(null) }

    // A new position must not start a search by itself.
    val search by rememberUpdatedState<suspend (String) -> List<OamSuggestion>> { text ->
        try {
            client.autocomplete(text, country, lang, near, limit, worldwide).data.mapNotNull { it.toSuggestion() }
        } catch (error: IOException) {
            if (fallback != null) {
                fallback(text, near)
            } else {
                onError(error)
                emptyList()
            }
        } catch (error: OamApiException) {
            onError(error)
            emptyList()
        }
    }
    val wait by rememberUpdatedState(debounce)
    val shortest by rememberUpdatedState(minChars)
    LaunchedEffect(state) {
        snapshotFlow { state.text.toString().trim() }.collectLatest { text ->
            if (text == chosen) return@collectLatest
            chosen = null
            if (text.length < shortest || !isFocused) {
                found = emptyList()
                return@collectLatest
            }
            delay(wait)
            found = search(text)
            isOpen = true
        }
    }

    val isExpanded = isOpen && isFocused && found.isNotEmpty()
    // The field opens the menu, not a tap on it.
    ExposedDropdownMenuBox(expanded = isExpanded, onExpandedChange = { isOpen = it }, modifier = modifier) {
        OutlinedTextField(
            state = state,
            modifier = Modifier
                .menuAnchor(ExposedDropdownMenuAnchorType.PrimaryEditable)
                .fillMaxWidth()
                .onFocusChanged { isFocused = it.isFocused },
            label = label?.let { { it() } },
            placeholder = placeholder,
            leadingIcon = leadingIcon,
            trailingIcon = trailingIcon,
            lineLimits = TextFieldLineLimits.SingleLine,
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
        )
        ExposedDropdownMenu(expanded = isExpanded, onDismissRequest = { isOpen = false }) {
            for (suggestion in found) {
                DropdownMenuItem(
                    text = {
                        Column {
                            Text(suggestion.name)
                            if (!suggestion.detail.isNullOrEmpty()) {
                                Text(
                                    suggestion.detail,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    overflow = TextOverflow.Ellipsis,
                                    maxLines = 1,
                                    style = MaterialTheme.typography.bodySmall,
                                )
                            }
                        }
                    },
                    onClick = {
                        isOpen = false
                        found = emptyList()
                        chosen = suggestion.label.trim()
                        state.setTextAndPlaceCursorAtEnd(suggestion.label)
                        onSelected(suggestion)
                    },
                )
            }
        }
    }
}

/** Null for an area without a known centre: it cannot be shown on a map. */
private fun GeocodeResult.toSuggestion(): OamSuggestion? = location?.let { OamSuggestion(name, it, id, detail()) }

/** "Rue 14, Hamdallaye, Bamako" without its first name. */
private fun GeocodeResult.detail(): String? {
    val label = displayName ?: return null
    if (!label.startsWith(name)) return label
    return label.removePrefix(name).trimStart(',', ' ').ifEmpty { null }
}
