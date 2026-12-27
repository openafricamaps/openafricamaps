package org.openafricamaps.estate.ui.explore

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import org.openafricamaps.estate.LocalGraph
import org.openafricamaps.estate.problemOf
import org.openafricamaps.estate.ui.parts.Banner
import org.openafricamaps.estate.ui.parts.Bar
import org.openafricamaps.estate.ui.parts.ListingCard
import org.openafricamaps.estate.ui.parts.Notice
import org.openafricamaps.estate.ui.parts.Tone
import org.openafricamaps.estate.ui.theme.Estate
import org.openafricamaps.estate.ui.theme.Sax

/** Les biens gardés. Ils s'ouvrent aussi sans réseau, tels qu'on les a vus. */
@Composable
fun FavoritesScreen(onListing: (String) -> Unit, onExplore: () -> Unit, onSignIn: () -> Unit, onProblem: (String) -> Unit) {
    val graph = LocalGraph.current
    val signedIn = graph.session.me != null
    var problem by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(signedIn) { problem = problemOf { graph.favorites.sync() } }
    val cards = graph.favorites.cards
    Column(Modifier.fillMaxSize().background(Estate.colors.ground)) {
        Bar("Favoris")
        LazyColumn(contentPadding = PaddingValues(16.dp, 4.dp, 16.dp, 24.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
            if (cards.isEmpty()) item {
                Notice(Sax.Heart, "Aucun bien gardé", "Touchez le cœur d'une annonce pour la retrouver ici, même sans réseau.", action = "Chercher un bien", onAction = onExplore)
            } else {
                problem?.let { item { Banner("$it Voici vos favoris tels que vous les avez vus.", Tone.BANCO, icon = Sax.Wifi) } }
                if (!signedIn) item { Banner("Ces favoris ne sont que sur ce téléphone.", Tone.PLAIN, action = "Me connecter pour les garder", onAction = onSignIn) }
                items(cards, { it.id }) { card ->
                    ListingCard(card, { onListing(card.id) }, Modifier.animateItem(), onProblem) {
                        val closed = when (card.status) {
                            "published" -> null
                            "closed" -> "Ce bien est pris."
                            else -> "Cette annonce n'est plus en ligne."
                        }
                        closed?.let { Banner(it, Tone.PLAIN) }
                    }
                }
            }
        }
    }
}
