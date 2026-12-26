package io.github.openafricamaps

import java.io.File
import java.io.IOException
import kotlin.math.abs
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue
import kotlin.time.Clock
import kotlin.time.Duration.Companion.milliseconds
import kotlin.time.Instant
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.long
import org.junit.runner.RunWith
import org.junit.runners.Parameterized

/**
 * Replays the drives of the TypeScript engine, recorded for the Flutter SDK by
 * `packages/flutter/tool/record-navigation.mjs`: same positions, same answers,
 * same events.
 */
@OptIn(ExperimentalCoroutinesApi::class)
@RunWith(Parameterized::class)
class NavigationParityTest(name: String, private val drive: JsonObject) {
    private val log = drive.getValue("log").jsonArray.map { it.jsonObject }
    private val requests = mutableListOf<CompletableDeferred<Route?>>()
    private var clock = 0L

    init {
        assertTrue(name.isNotEmpty())
    }

    @Test
    fun `gives the same events`() = runTest {
        val options = drive.getValue("options").jsonObject
        val session = NavigationSession(
            { _, _ -> CompletableDeferred<Route?>().also(requests::add).await() },
            destination = point(options.getValue("destination")),
            scope = backgroundScope,
            waypoints = options["waypoints"]?.jsonArray.orEmpty().map(::point),
            options = options(options),
            clock = object : Clock {
                override fun now() = Instant.fromEpochMilliseconds(clock)
            },
        )
        val events = mutableListOf<JsonArray>()
        backgroundScope.launch { session.events.collect { event -> describe(event)?.let(events::add) } }
        runCurrent()

        var line = 0
        while (line < log.size) {
            val call = log[line++]
            clock = call.getValue("at").jsonPrimitive.long
            val before = "${call["op"]} at line $line"
            play(session, call, events)

            val expected = mutableListOf<JsonArray>()
            var state: JsonArray? = null
            while (line < log.size && "op" !in log[line]) {
                val entry = log[line++]
                entry["event"]?.let { expected += it.jsonArray }
                entry["state"]?.let { state = it.jsonArray }
            }
            state?.let { compare(it, session.state, before) }
            runCurrent()
            assertEquals(expected, events, before)
            events.clear()
        }
    }

    private suspend fun TestScope.play(session: NavigationSession, call: JsonObject, events: MutableList<JsonArray>) {
        when (val op = call.getValue("op").jsonPrimitive.content) {
            "start" -> {
                val planned = call["routes"]?.jsonArray?.map { routes[it.jsonPrimitive.int] }
                backgroundScope.launch(start = kotlinx.coroutines.CoroutineStart.UNDISPATCHED) {
                    try {
                        session.start(point(call.getValue("from")), planned)
                    } catch (_: Exception) {
                        events += array("start failed")
                    }
                }
            }
            "fix" -> {
                // JSON has no NaN: the recording holds null.
                val fix = call.getValue("fix").jsonArray.map { it.jsonPrimitive.doubleOrNull }
                session.updatePosition(
                    GeoPoint(fix[0] ?: Double.NaN, fix[1] ?: Double.NaN),
                    heading = fix.getOrNull(2),
                    speed = fix.getOrNull(3),
                )
            }
            "reroute" -> backgroundScope.launch(start = kotlinx.coroutines.CoroutineStart.UNDISPATCHED) { session.reroute() }
            "skip" -> session.skipWaypoint()
            "stop" -> session.stop()
            "answer" -> {
                val request = requests[call.getValue("id").jsonPrimitive.int]
                if (call["failed"]?.jsonPrimitive?.booleanOrNull == true) {
                    request.completeExceptionally(IOException("offline"))
                } else {
                    try {
                        val data = oamJson.decodeFromJsonElement<DirectionsResult>(call.getValue("data"))
                        request.complete(data.routes.firstOrNull())
                    } catch (error: SerializationException) {
                        request.completeExceptionally(error)
                    }
                }
            }
            else -> error("Unknown call: $op")
        }
    }

    private fun compare(expected: JsonArray, state: NavigationState, before: String) {
        val actual = array(
            state.status.name.lowercase(),
            state.isOffRoute,
            state.isRerouting,
            state.remainingDistanceMeters,
            state.remainingDurationSeconds,
            state.distanceToNextManeuverMeters,
            state.nextManeuver?.type?.toString(),
            state.nextStop?.index,
        )
        assertEquals(expected.size, actual.size)
        expected.zip(actual).forEachIndexed { i, (wanted, value) ->
            val number = wanted.jsonPrimitive.doubleOrNull
            val same = if (number == null || i == 7) {
                wanted == value
            } else {
                // The recording rounds to one decimal.
                abs(number - (value.jsonPrimitive.doubleOrNull ?: Double.NaN)) <= 0.06
            }
            assertTrue(same, "$before, value $i: expected $wanted, got $value")
        }
    }

    companion object {
        private val recording = oamJson.parseToJsonElement(File(System.getProperty("oam.drives")).readText()).jsonObject
        private val routes = recording.getValue("routes").jsonArray.map { oamJson.decodeFromJsonElement<Route>(it) }

        @JvmStatic
        @Parameterized.Parameters(name = "{index}. {0}")
        fun drives(): List<Array<Any>> {
            val drives = recording.getValue("drives").jsonArray.map { it.jsonObject }
            check(drives.size >= 46) { "The recording is incomplete: ${drives.size} drives." }
            return drives.map { arrayOf(it.getValue("name").jsonPrimitive.content, it) }
        }

        private fun array(vararg values: Any?) = JsonArray(values.map(::jsonValue))

        private fun describe(event: NavigationEvent): JsonArray? = when (event) {
            is NavigationEvent.Announcement -> array(
                "announcement",
                event.stage.name.lowercase(),
                event.maneuver.type,
                event.distanceMeters,
                event.text,
            )
            is NavigationEvent.Maneuver -> array("maneuver", event.maneuver?.type, event.distanceMeters)
            is NavigationEvent.OffRoute -> array("offroute")
            is NavigationEvent.Rerouting -> array("rerouting")
            is NavigationEvent.Rerouted -> array("rerouted", event.route.distanceMeters.toInt())
            is NavigationEvent.Waypoint -> array("waypoint", event.index)
            is NavigationEvent.Arrival -> array("arrival")
            is NavigationEvent.Problem -> array("error", event.error.code.name)
            is NavigationEvent.Progress -> null
        }

        private fun point(raw: JsonElement): GeoPoint = when (raw) {
            is JsonArray -> GeoPoint(raw[0].jsonPrimitive.double(), raw[1].jsonPrimitive.double())
            else -> oamJson.decodeFromJsonElement(raw)
        }

        private fun JsonPrimitive.double() = checkNotNull(doubleOrNull)

        private fun options(raw: JsonObject): NavigationOptions {
            val known = setOf(
                "destination", "waypoints", "mode", "lang", "avoid", "autoReroute", "offRouteThresholdMeters",
                "offRouteWindowMs", "rerouteCooldownMs", "rerouteTimeoutMs", "arrivalRadiusMeters", "maxSpeedMps",
            )
            check(known.containsAll(raw.keys)) { "The recording has an option this test ignores: ${raw.keys - known}" }
            fun number(key: String) = raw[key]?.takeIf { it !is JsonNull }?.jsonPrimitive?.double()
            fun delay(key: String) = number(key)?.milliseconds
            val defaults = NavigationOptions()
            return NavigationOptions(
                autoReroute = raw["autoReroute"]?.jsonPrimitive?.booleanOrNull ?: true,
                offRouteThresholdMeters = number("offRouteThresholdMeters") ?: defaults.offRouteThresholdMeters,
                offRouteWindow = delay("offRouteWindowMs") ?: defaults.offRouteWindow,
                rerouteCooldown = delay("rerouteCooldownMs") ?: defaults.rerouteCooldown,
                rerouteTimeout = delay("rerouteTimeoutMs") ?: defaults.rerouteTimeout,
                arrivalRadiusMeters = number("arrivalRadiusMeters") ?: defaults.arrivalRadiusMeters,
                maxSpeedMps = number("maxSpeedMps") ?: defaults.maxSpeedMps,
            )
        }
    }
}
