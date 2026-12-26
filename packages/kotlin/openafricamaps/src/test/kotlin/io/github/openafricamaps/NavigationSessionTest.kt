package io.github.openafricamaps

import java.io.IOException
import java.util.concurrent.atomic.AtomicInteger
import kotlin.concurrent.thread
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertIs
import kotlin.test.assertTrue
import kotlin.time.Clock
import kotlin.time.Duration.Companion.seconds
import kotlin.time.Instant
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.awaitCancellation
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.toList
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.withTimeout

/** What the recorded drives cannot show: coroutines, threads, late listeners. */
@OptIn(ExperimentalCoroutinesApi::class)
class NavigationSessionTest {
    private val from = GeoPoint(12.64, -8.0)
    private val to = GeoPoint(12.64, -7.99)
    private var now = Instant.parse("2026-01-01T09:00:00Z")
    private val clock = object : Clock {
        override fun now() = this@NavigationSessionTest.now
    }

    private fun route(a: GeoPoint = from, b: GeoPoint = to) = Route(
        distanceMeters = distanceMeters(a, b),
        durationSeconds = 100.0,
        points = listOf(a, b),
        legs = listOf(
            RouteLeg(
                maneuvers = listOf(
                    RouteManeuver(ManeuverType.DEPART, location = a),
                    RouteManeuver(
                        ManeuverType.ARRIVE,
                        location = b,
                        distanceMeters = distanceMeters(a, b),
                        voiceInstruction = "arrived",
                    ),
                ),
            ),
        ),
    )

    private fun TestScope.session(loader: RouteLoader = RouteLoader { a, b -> route(a, b) }) =
        NavigationSession(loader, to, backgroundScope, clock = clock)

    @Test
    fun `keeps the first events for a listener that comes late`() = runTest {
        val session = session()
        session.start(from)
        assertIs<NavigationEvent.Maneuver>(session.events.first())
        session.stop()
    }

    @Test
    fun `gives every listener the whole drive, in order`() = runTest {
        val session = session()
        val heard = List(2) { mutableListOf<NavigationEvent>() }
        heard.forEach { events -> backgroundScope.launch { session.events.toList(events) } }
        runCurrent()
        session.start(from)
        val drive = RouteDrive(session.route!!.points)
        var meters = 0.0
        while (session.state.status == NavigationStatus.NAVIGATING) {
            now += 5.seconds
            meters += 50
            val (point, heading) = drive.at(meters)
            session.updatePosition(point, heading, 10.0)
        }
        runCurrent()
        assertEquals(heard[0], heard[1])
        assertEquals(1, heard[0].count { it is NavigationEvent.Arrival })
        assertEquals("arrived", heard[0].filterIsInstance<NavigationEvent.Announcement>().last().text)
        val state = session.state
        assertEquals(NavigationStatus.ARRIVED, state.status)
        assertEquals(0.0, state.remainingDistanceMeters)
        assertEquals(now, state.arrivalTime)
    }

    @Test
    fun `can start again after a failure or a cancellation`() = runTest {
        var answer: suspend () -> Route? = { throw IOException("offline") }
        val session = session { _, _ -> answer() }
        assertFailsWith<IOException> { session.start(from) }
        assertEquals(NavigationStatus.IDLE, session.state.status)

        answer = { null }
        assertEquals(
            NavigationErrorCode.INVALID_ROUTE,
            assertFailsWith<NavigationException> { session.start(from) }.code,
        )

        answer = { awaitCancellation() }
        val waiting = launch { session.start(from) }
        runCurrent()
        assertEquals(NavigationStatus.STARTING, session.state.status)
        assertEquals(
            NavigationErrorCode.ALREADY_STARTED,
            assertFailsWith<NavigationException> { session.start(from) }.code,
        )
        waiting.cancel()
        waiting.join()
        assertEquals(NavigationStatus.IDLE, session.state.status)

        answer = { route() }
        assertEquals(NavigationStatus.NAVIGATING, session.start(from).status)
    }

    @Test
    fun `a cancelled reroute no longer counts`() = runTest {
        val session = session { _, _ -> awaitCancellation() }
        session.start(from, listOf(route()))
        val waiting = launch { session.reroute() }
        runCurrent()
        assertTrue(session.state.isRerouting)
        waiting.cancel()
        waiting.join()
        assertEquals(false, session.state.isRerouting)
    }

    @Test
    fun `an answer after stop changes nothing`() = runTest {
        val answer = CompletableDeferred<Route?>()
        val session = session { _, _ -> answer.await() }
        val started = launch { assertEquals(NavigationStatus.STOPPED, session.start(from).status) }
        runCurrent()
        session.stop()
        answer.complete(route())
        started.join()
        assertEquals(NavigationStatus.STOPPED, session.state.status)
    }

    @Test
    fun `refuses unusable points and routes`() = runTest {
        assertFailsWith<NavigationException> {
            NavigationSession({ _, _ -> null }, GeoPoint(91.0, 0.0), backgroundScope)
        }
        val session = session()
        assertFailsWith<NavigationException> { session.start(GeoPoint(Double.NaN, 0.0)) }
        assertFailsWith<NavigationException> { session.start(from, emptyList()) }
        assertFailsWith<NavigationException> { session.start(from, listOf(route().copy(points = listOf(from)))) }
        assertEquals(NavigationStatus.IDLE, session.state.status)
    }

    @Test
    fun `takes positions from any thread`() = runBlocking {
        val requests = AtomicInteger()
        val scope = kotlinx.coroutines.CoroutineScope(Dispatchers.Default + kotlinx.coroutines.SupervisorJob())
        val session = NavigationSession(
            { a, b -> route(a, b).also { requests.incrementAndGet() } },
            to,
            scope,
            options = NavigationOptions(offRouteWindow = 0.seconds, rerouteCooldown = 0.seconds),
        )
        session.start(from)
        val far = GeoPoint(12.6409, -7.998)
        List(4) {
            thread { repeat(500) { session.updatePosition(far); session.state; session.routes } }
        }.forEach(Thread::join)
        withTimeout(5000) { while (session.state.isRerouting) kotlinx.coroutines.delay(10) }
        assertTrue(requests.get() > 1)
        assertEquals(NavigationStatus.NAVIGATING, session.state.status)
        scope.coroutineContext[kotlinx.coroutines.Job]!!.cancel()
    }
}
