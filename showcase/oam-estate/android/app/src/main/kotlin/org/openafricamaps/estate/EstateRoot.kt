package org.openafricamaps.estate

import androidx.activity.compose.LocalActivity
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import androidx.core.view.WindowCompat
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.NavDestination.Companion.hasRoute
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.NavHostController
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import androidx.navigation.toRoute
import kotlin.time.Duration.Companion.seconds
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.serialization.Serializable
import org.openafricamaps.estate.ui.account.AccountScreen
import org.openafricamaps.estate.ui.account.PlacesScreen
import org.openafricamaps.estate.ui.account.SignInScreen
import org.openafricamaps.estate.ui.explore.ExploreModel
import org.openafricamaps.estate.ui.explore.ExploreScreen
import org.openafricamaps.estate.ui.explore.FavoritesScreen
import org.openafricamaps.estate.ui.explore.WhereScreen
import org.openafricamaps.estate.ui.listing.ListingScreen
import org.openafricamaps.estate.ui.parts.Bar
import org.openafricamaps.estate.ui.parts.Label
import org.openafricamaps.estate.ui.parts.Notice
import org.openafricamaps.estate.ui.parts.Rule
import org.openafricamaps.estate.ui.publish.EditorModel
import org.openafricamaps.estate.ui.publish.EditorScreen
import org.openafricamaps.estate.ui.publish.MineScreen
import org.openafricamaps.estate.ui.talks.MessagesScreen
import org.openafricamaps.estate.ui.talks.ThreadScreen
import org.openafricamaps.estate.ui.theme.ControlShape
import org.openafricamaps.estate.ui.theme.Estate
import org.openafricamaps.estate.ui.theme.EstateTheme
import org.openafricamaps.estate.ui.theme.Sax
import org.openafricamaps.estate.ui.theme.SaxIcon
import org.openafricamaps.estate.ui.theme.Type

@Serializable sealed interface Route
@Serializable data object Explore : Route
@Serializable data object Kept : Route
@Serializable data object Mine : Route
@Serializable data object Messages : Route
@Serializable data object Account : Route
@Serializable data object Where : Route
@Serializable data object SignIn : Route
@Serializable data object Places : Route
@Serializable data class OneListing(val id: String) : Route
@Serializable data class OneThread(val id: String) : Route
@Serializable data class Editor(val id: String? = null) : Route

private class Tab(val route: Route, val name: String, val icon: Sax)

private val TABS = listOf(
    Tab(Explore, "Chercher", Sax.SearchNormal1), Tab(Kept, "Favoris", Sax.Heart), Tab(Mine, "Publier", Sax.AddSquare),
    Tab(Messages, "Messages", Sax.Messages2), Tab(Account, "Compte", Sax.User),
)

@Composable
fun EstateRoot(graph: Graph, nav: NavHostController = rememberNavController()) {
    CompositionLocalProvider(LocalGraph provides graph) {
        EstateTheme(graph.settings.look) {
            val colors = Estate.colors
            val activity = LocalActivity.current
            LaunchedEffect(colors.dark) {
                activity?.window?.let { WindowCompat.getInsetsController(it, it.decorView) }?.run {
                    isAppearanceLightStatusBars = !colors.dark
                    isAppearanceLightNavigationBars = !colors.dark
                }
            }
            LaunchedEffect(graph.session.me?.id) {
                while (graph.session.me != null) {
                    graph.countUnread()
                    delay(60.seconds)
                }
            }
            Screens(graph, nav)
        }
    }
}

@Composable
private fun Screens(graph: Graph, nav: NavHostController) {
    val resolver = LocalContext.current.contentResolver
    val explore = viewModel { ExploreModel(graph) }
    var drawing by rememberSaveable { mutableStateOf(false) }
    val notes = remember { SnackbarHostState() }
    val scope = rememberCoroutineScope()
    val say: (String) -> Unit = { text -> scope.launch { notes.currentSnackbarData?.dismiss(); notes.showSnackbar(text) } }
    val back: () -> Unit = { nav.popBackStack() }
    val signIn = { nav.navigate(SignIn) }
    val listing = { id: String -> nav.navigate(OneListing(id)) }
    val current by nav.currentBackStackEntryAsState()
    val tab = TABS.find { tab -> current?.destination?.hasRoute(tab.route::class) == true }

    Box(Modifier.fillMaxSize().background(Estate.colors.ground)) {
        Column(Modifier.fillMaxSize()) {
            NavHost(nav, Explore, Modifier.weight(1f), enterTransition = { fadeIn() }, exitTransition = { fadeOut() }) {
                composable<Explore> { ExploreScreen(explore, drawing, { drawing = it }, { nav.navigate(Where) }, listing, say) }
                composable<Where> { WhereScreen(explore, { drawing = true; back() }, listing, back, back) }
                composable<Kept> { FavoritesScreen(listing, { nav.tab(Explore) }, signIn, say) }
                composable<Mine> {
                    if (graph.session.me == null) Guest(signIn) else MineScreen(null, { nav.navigate(Editor()) }, { nav.navigate(Editor(it)) }, listing)
                }
                composable<Messages> { MessagesScreen({ nav.navigate(OneThread(it)) }, signIn, { nav.tab(Explore) }) }
                composable<Account> { AccountScreen(signIn, { nav.tab(Mine) }, { nav.navigate(Places) }) }
                composable<Places> { PlacesScreen(back) }
                composable<SignIn> { SignInScreen(back, back) }
                composable<OneListing> { entry ->
                    ListingScreen(entry.toRoute<OneListing>().id, back, signIn, { nav.navigate(OneThread(it)) }, { nav.navigate(Places) }, { nav.navigate(Editor(it)) }, say)
                }
                composable<OneThread> { entry -> ThreadScreen(entry.toRoute<OneThread>().id, back, listing) }
                composable<Editor> { entry ->
                    val id = entry.toRoute<Editor>().id
                    EditorScreen(viewModel { EditorModel(graph, resolver, id) }, back) { sent ->
                        back()
                        say(if (sent) "Annonce envoyée. Nous la relisons." else "C'est enregistré.")
                    }
                }
            }
            if (tab != null && !drawing) Tabs(tab, graph.unread) { nav.tab(it.route) }
        }
        SnackbarHost(notes, Modifier.align(Alignment.BottomCenter).navigationBarsPadding().padding(bottom = 76.dp)) { note ->
            Box(Modifier.padding(16.dp).clip(ControlShape).background(Estate.colors.ink).padding(16.dp, 12.dp)) { Label(note.visuals.message, color = Estate.colors.ground) }
        }
    }
}

/** Un onglet garde son état quand on en change. */
private fun NavHostController.tab(route: Route) = navigate(route) {
    popUpTo(graph.findStartDestination().id) { saveState = true }
    launchSingleTop = true
    restoreState = true
}

@Composable
private fun Guest(onSignIn: () -> Unit) {
    Column(Modifier.fillMaxSize().background(Estate.colors.ground)) {
        Bar("Publier")
        Notice(Sax.House2, "Louez ou vendez votre bien", "C'est gratuit. Votre numéro suffit pour commencer.", action = "Me connecter", onAction = onSignIn)
    }
}

@Composable
private fun Tabs(current: Tab, unread: Int, onTab: (Tab) -> Unit) {
    val colors = Estate.colors
    // Cinq mots côte à côte : au-delà d'un cran de plus, ils seraient coupés. Les icônes et les titres portent le reste.
    val density = LocalDensity.current
    val capped = Density(density.density, density.fontScale.coerceAtMost(1.1f))
    Column(Modifier.background(colors.surface)) {
        Rule()
        Row(Modifier.fillMaxWidth().selectableGroup().navigationBarsPadding()) {
            for (tab in TABS) {
                val on = tab === current
                val ink = if (on) colors.olive else colors.soft
                Column(
                    Modifier.weight(1f).selectable(on, role = Role.Tab) { onTab(tab) }.heightIn(min = 60.dp).padding(vertical = 7.dp)
                        .semantics { if (tab.route == Messages && unread > 0) contentDescription = "Messages, $unread non lus" },
                    Arrangement.spacedBy(2.dp, Alignment.CenterVertically), Alignment.CenterHorizontally,
                ) {
                    Box {
                        SaxIcon(tab.icon, null, filled = on, tint = ink)
                        if (tab.route == Messages && unread > 0) Box(Modifier.align(Alignment.TopEnd).clip(CircleShape).background(colors.banco).padding(5.dp))
                    }
                    CompositionLocalProvider(LocalDensity provides capped) { Label(tab.name, style = if (on) Type.smallStrong else Type.small, color = ink, lines = 1, align = TextAlign.Center) }
                }
            }
        }
    }
}
