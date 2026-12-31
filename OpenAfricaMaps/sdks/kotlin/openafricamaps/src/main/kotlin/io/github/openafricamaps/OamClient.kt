package io.github.openafricamaps

import java.io.IOException
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException
import kotlin.time.Duration
import kotlin.time.Duration.Companion.milliseconds
import kotlin.time.Duration.Companion.seconds
import kotlin.time.Instant
import kotlinx.coroutines.delay
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.boolean
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import okhttp3.Call
import okhttp3.Callback
import okhttp3.Headers
import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response

/**
 * Calls the OpenAfricaMaps API.
 *
 * ```kotlin
 * val oam = OamClient("https://maps.example.org", apiKey = "…")
 * val found = oam.search("pharmacie", near = GeoPoint(12.64, -8.0))
 * ```
 *
 * Every `suspend` method throws an [OamApiException] when the API refuses, and
 * an [IOException] when it cannot be reached or is too slow. Cancelling the
 * coroutine stops the request.
 *
 * @param baseUrl with or without `/v1` at the end.
 * @param timeout for one attempt, answer included.
 * @param maxRetries extra attempts after a 429 or 503 answer.
 * @param httpClient yours, to share its connections, cache or interceptors.
 */
public class OamClient(
    baseUrl: String,
    apiKey: String? = null,
    public val timeout: Duration = 15.seconds,
    public val maxRetries: Int = 2,
    httpClient: OkHttpClient = sharedHttpClient,
) {
    /** Ends with `/v1`. */
    public val baseUrl: String = baseUrl.trim().trimEnd('/').let { if (it.endsWith("/v1")) it else "$it/v1" }
    public val apiKey: String? = apiKey?.trim()?.ifEmpty { null }

    private val root: HttpUrl = this.baseUrl.toHttpUrl()
    private val http: OkHttpClient = httpClient.newBuilder()
        .callTimeout(timeout)
        // OkHttp repeats a 503 "Retry-After: 0" by itself, on top of maxRetries.
        .addNetworkInterceptor { chain ->
            val answer = chain.proceed(chain.request())
            if (answer.code == 503 && answer.header("Retry-After") == "0") {
                answer.newBuilder().removeHeader("Retry-After").build()
            } else {
                answer
            }
        }
        .build()

    // ── Places: search ──────────────────────────────────────────────────────

    /** Finds the position of an address or a locality. */
    public suspend fun geocode(
        q: String,
        country: String? = null,
        lang: String? = null,
        /** Closer results first. */
        at: GeoPoint? = null,
        limit: Int? = null,
        /** Also search outside the default country. */
        worldwide: Boolean? = null,
    ): OamResponse<List<GeocodeResult>> = get(
        "places/geocode",
        "q" to q,
        "country" to country,
        "lang" to lang,
        "at" to at,
        "limit" to limit,
        "worldwide" to worldwide,
    )

    /** One entry per item, in the same order. */
    public suspend fun geocodeBatch(items: List<GeocodeQuery>): OamResponse<List<BatchItem<List<GeocodeResult>>>> = post(
        "places/geocode/batch",
        "items" to items.map {
            jsonOf("q" to it.q, "country" to it.country, "lang" to it.lang, "at" to it.at, "limit" to it.limit)
        },
        read = { batch(it, "results") },
    )

    /** Suggestions while the user types. */
    public suspend fun autocomplete(
        q: String,
        country: String? = null,
        lang: String? = null,
        /** Closer results first. */
        at: GeoPoint? = null,
        limit: Int? = null,
        /** Also search outside the default country. */
        worldwide: Boolean? = null,
    ): OamResponse<List<GeocodeResult>> = get(
        "places/autocomplete",
        "q" to q,
        "country" to country,
        "lang" to lang,
        "at" to at,
        "limit" to limit,
        "worldwide" to worldwide,
    )

    /** Describes a position. [ReverseDetail.ADDRESS] adds the street, in `address`. */
    public suspend fun reverse(
        at: GeoPoint,
        detail: ReverseDetail? = null,
        lang: String? = null,
    ): OamResponse<ReverseGeocodeResult> =
        get("places/geocode/reverse", "at" to at, "detail" to detail, "language" to lang)

    /** One entry per point, in the same order. */
    public suspend fun reverseBatch(
        points: List<GeoPoint>,
        detail: ReverseDetail? = null,
    ): OamResponse<List<BatchItem<ReverseGeocodeResult>>> = post(
        "places/geocode/reverse/batch",
        "points" to points.map {
            jsonOf("latitude" to it.latitude, "longitude" to it.longitude, "detail" to detail)
        },
        read = { batch(it, "result") },
    )

    /**
     * Checks a written address ("Rue 14, Badalabougou, Bamako") piece by piece
     * and proposes a clean version. [near] chooses between places of the same
     * name.
     */
    public suspend fun validateAddress(
        address: String,
        country: String? = null,
        near: GeoPoint? = null,
    ): OamResponse<AddressValidationResult> =
        get("places/address-validation", "address" to address, "country" to country, "near" to near)

    /**
     * Plus Code of a position. With [near], the answer also has the short code
     * to write next to the name of that town. A [length] of 11 marks a square
     * of 3 m instead of 14 m.
     */
    public suspend fun encodePlusCode(
        at: GeoPoint,
        near: GeoPoint? = null,
        length: Int? = null,
    ): OamResponse<PlusCodeResult> = get("places/plus-codes", "at" to at, "near" to near, "length" to length)

    /** Position of a Plus Code. A short code needs [near]. */
    public suspend fun decodePlusCode(code: String, near: GeoPoint? = null): OamResponse<PlusCodeResult> =
        get("places/plus-codes", "code" to code, "near" to near)

    /** Places and addresses in one call; [limit] applies to each. */
    public suspend fun search(
        q: String,
        country: String? = null,
        /** Nearest places first, and closer addresses preferred. */
        near: GeoPoint? = null,
        /** Keeps the places within this distance; needs [near]. */
        radiusMeters: Int? = null,
        limit: Int? = null,
        /** Also search addresses outside the default country. */
        worldwide: Boolean? = null,
    ): OamResponse<SearchResult> = get(
        "places/search",
        "q" to q,
        "country" to country,
        "near" to near,
        "radius" to radiusMeters,
        "limit" to limit,
        "worldwide" to worldwide,
    )

    // ── Places ──────────────────────────────────────────────────────────────

    /** One page of places; the next one starts at `meta.nextCursor`. */
    public suspend fun places(
        country: String? = null,
        /** Area id; the areas it contains are included. */
        area: String? = null,
        /** Locality id. */
        locality: String? = null,
        q: String? = null,
        /** Category slug, see [categories]. */
        category: String? = null,
        /** `osm`, `custom` (added by the operator) or `overture`. */
        source: String? = null,
        near: GeoPoint? = null,
        /** Needs [near]. */
        radiusMeters: Int? = null,
        bbox: GeoBounds? = null,
        openNow: Boolean? = null,
        limit: Int? = null,
        cursor: String? = null,
    ): OamResponse<List<Place>> = get(
        "places",
        "country" to country,
        "area" to area,
        "locality" to locality,
        "q" to q,
        "category" to category,
        "source" to source,
        "near" to near,
        "radius" to radiusMeters,
        "bbox" to bbox,
        "openNow" to openNow,
        "limit" to limit,
        "cursor" to cursor,
    )

    public suspend fun place(id: String): OamResponse<Place> = get(url("places", id))

    public suspend fun categories(): OamResponse<List<Category>> = get("places/categories")

    /** Places close to a route, such as `Route.points`. */
    public suspend fun placesAlongRoute(
        route: List<GeoPoint>,
        bufferMeters: Int? = null,
        category: String? = null,
        q: String? = null,
        openNow: Boolean? = null,
        limit: Int? = null,
    ): OamResponse<List<Place>> = post(
        "places/along-route",
        "route" to lineString(route),
        "bufferMeters" to bufferMeters,
        "category" to category,
        "q" to q,
        "openNow" to openNow,
        "limit" to limit,
    )

    /** Counts places by category around [center]. */
    public suspend fun aggregatePlaces(
        center: GeoPoint,
        radiusMeters: Int? = null,
        categories: List<String>? = null,
    ): OamResponse<PlacesAggregateResult> = post(
        "places/aggregate",
        "center" to center,
        "radiusMeters" to radiusMeters,
        "categories" to categories,
    )

    /** Counts places by category inside [polygon]. */
    public suspend fun aggregatePlaces(
        polygon: GeoPolygon,
        categories: List<String>? = null,
    ): OamResponse<PlacesAggregateResult> =
        post("places/aggregate", "polygon" to polygon.toGeoJson(), "categories" to categories)

    // ── Regions ─────────────────────────────────────────────────────────────

    public suspend fun countries(): OamResponse<List<Country>> = get("regions/countries")

    public suspend fun country(iso2: String): OamResponse<Country> = get(url("regions/countries", iso2))

    /** Administrative areas of a country, widest first. */
    public suspend fun areas(
        iso2: String,
        /** 1 (widest) to 4. */
        level: Int? = null,
        /** Id of the area that directly contains them. */
        parent: String? = null,
        q: String? = null,
        limit: Int? = null,
    ): OamResponse<List<Area>> = get(
        url(
            "regions/countries",
            iso2,
            "areas",
            query = listOf("level" to level, "parent" to parent, "q" to q, "limit" to limit),
        ),
    )

    /** One area, with the areas that contain it. */
    public suspend fun area(idOrSlug: String): OamResponse<Area> = get(url("regions/areas", idOrSlug))

    /**
     * Zones that contain each point: administrative areas, polygons or circles.
     * Nothing is stored; send the zones with the points. Up to 100 points and
     * 50 zones.
     */
    public suspend fun geofence(
        points: List<GeofencePoint>,
        zones: List<GeofenceZone>,
    ): OamResponse<List<GeofenceResult>> = post(
        "regions/geofence",
        "points" to points.map {
            jsonOf("id" to it.id, "latitude" to it.location.latitude, "longitude" to it.location.longitude)
        },
        "zones" to zones.map { zone ->
            when (zone) {
                is GeofenceZone.Area -> jsonOf("id" to zone.id, "area" to zone.area)
                is GeofenceZone.Polygon -> jsonOf("id" to zone.id, "polygon" to zone.polygon.toGeoJson())
                is GeofenceZone.Circle ->
                    jsonOf("id" to zone.id, "center" to zone.center, "radiusMeters" to zone.radiusMeters)
            }
        },
    )

    /** Time zone and local time of a place, now or at [time]. */
    public suspend fun timeZone(
        at: GeoPoint,
        time: Instant? = null,
        lang: String? = null,
    ): OamResponse<TimeZoneResult> = get("regions/timezone", "at" to at, "time" to time, "language" to lang)

    /** Cities, villages and neighbourhoods. */
    public suspend fun localities(
        country: String? = null,
        /** Exact names come first, then those that begin with it. */
        q: String? = null,
        /** One kind or several separated by commas, e.g. `QUARTER,SUBURB`. */
        kind: String? = null,
        /** Area id; the areas it contains are included. */
        area: String? = null,
        limit: Int? = null,
        /** Adds `boundary`, and leaves out localities without one. Heavy. */
        geometry: Boolean? = null,
    ): OamResponse<List<Locality>> = get(
        "regions/localities",
        "country" to country,
        "q" to q,
        "kind" to kind,
        "area" to area,
        "limit" to limit,
        "geometry" to geometry,
    )

    /** One locality, by the id that [localities] or [reverse] gave. */
    public suspend fun locality(
        id: String,
        /** Adds `boundary`, empty when none is known. */
        geometry: Boolean? = null,
    ): OamResponse<Locality> = get(url("regions/localities", id, query = listOf("geometry" to geometry)))

    // ── Routes ──────────────────────────────────────────────────────────────

    public suspend fun directions(
        from: GeoPoint,
        to: GeoPoint,
        via: List<GeoPoint> = emptyList(),
        mode: TransportMode? = null,
        alternatives: Boolean? = null,
        avoid: List<AvoidFeature> = emptyList(),
        departureTime: Instant? = null,
    ): OamResponse<DirectionsResult> = if (via.isEmpty()) {
        get(
            "routes/directions",
            "from" to from,
            "to" to to,
            "mode" to mode,
            "alternatives" to alternatives,
            "avoid" to avoid.joinToString(","),
            "departure_time" to departureTime,
        )
    } else {
        post(
            "routes/directions",
            "waypoints" to listOf(from) + via + to,
            "mode" to mode,
            "alternatives" to alternatives,
            "avoid" to avoid.ifEmpty { null },
            "departure_time" to departureTime,
        )
    }

    /** A route with written and spoken instructions, for [NavigationSession]. */
    public suspend fun navigation(
        from: GeoPoint,
        to: GeoPoint,
        mode: TransportMode? = null,
        lang: String? = null,
        avoid: List<AvoidFeature> = emptyList(),
        departureTime: Instant? = null,
        /** Named in the arrival instruction. */
        destinationName: String? = null,
    ): OamResponse<DirectionsResult> = get(
        "routes/navigation",
        "from" to from,
        "to" to to,
        "mode" to mode,
        "language" to lang,
        "avoid" to avoid.joinToString(","),
        "departure_time" to departureTime,
        "destination_name" to destinationName,
    )

    public suspend fun eta(
        from: GeoPoint,
        to: GeoPoint,
        mode: TransportMode? = null,
        departAt: Instant? = null,
        avoid: List<AvoidFeature> = emptyList(),
    ): OamResponse<EtaResult> = get(
        "routes/eta",
        "from" to from,
        "to" to to,
        "mode" to mode,
        "depart_at" to departAt,
        "avoid" to avoid.joinToString(","),
    )

    /** Durations and distances from every origin to every destination. */
    public suspend fun matrix(
        origins: List<GeoPoint>,
        /** The origins again when null. */
        destinations: List<GeoPoint>? = null,
        mode: TransportMode? = null,
        /** Now when null. Counts when the service has rush hours. */
        departureTime: Instant? = null,
    ): OamResponse<MatrixResult> = get(
        "routes/matrix",
        "origins" to origins.joinToString(";"),
        "destinations" to destinations?.joinToString(";"),
        "mode" to mode,
        "departure_time" to departureTime,
    )

    /** Puts a recorded GPS track back on the roads. */
    public suspend fun mapMatching(
        path: List<TrackPoint>,
        mode: TransportMode? = null,
    ): OamResponse<MapMatchResult> = post(
        "routes/map-matching",
        "mode" to mode,
        "path" to path.map {
            jsonOf(
                "latitude" to it.location.latitude,
                "longitude" to it.location.longitude,
                "timestamp" to it.timestamp?.epochSeconds,
                "accuracyMeters" to it.accuracyMeters,
            )
        },
    )

    /** Best order to visit [waypoints]. */
    public suspend fun optimize(
        waypoints: List<GeoPoint>,
        mode: TransportMode? = null,
        /** Come back to the starting point. */
        roundtrip: Boolean? = null,
        source: TourSource? = null,
        destination: TourDestination? = null,
        /**
         * Stops that must come before others, as indices of [waypoints]:
         * `listOf(1 to 2)` passes by waypoint 1, the pickup, before waypoint 2,
         * its delivery.
         */
        before: List<Pair<Int, Int>> = emptyList(),
        /** Now when null. Counts when the service has rush hours. */
        departureTime: Instant? = null,
    ): OamResponse<OptimizeResult> = post(
        "routes/optimize",
        "waypoints" to waypoints,
        "mode" to mode,
        "departure_time" to departureTime,
        "roundtrip" to roundtrip,
        "source" to source,
        "destination" to destination,
        "before" to before.map { it.toList() }.ifEmpty { null },
    )

    /**
     * Shares stops between several drivers: who serves what, in which order,
     * within capacities and hours. Up to 20 vehicles and 80 stops.
     */
    public suspend fun optimizeFleet(
        vehicles: List<FleetVehicle>,
        stops: List<FleetStop>,
        mode: TransportMode? = null,
        /** Now when null. */
        departureTime: Instant? = null,
        /** Tours of similar length rather than the shortest total. */
        balance: Boolean? = null,
        /** `false` leaves out the line of each tour, for a faster answer. */
        geometry: Boolean? = null,
    ): OamResponse<FleetResult> = post(
        "routes/optimize/fleet",
        "vehicles" to vehicles.map {
            jsonOf(
                "id" to it.id,
                "start" to it.start,
                "end" to it.end,
                "openEnd" to it.openEnd,
                "capacity" to it.capacity,
                "maxStops" to it.maxStops,
                "availableFrom" to it.availableFrom,
                "availableUntil" to it.availableUntil,
            )
        },
        "stops" to stops.map {
            jsonOf(
                "id" to it.id,
                "latitude" to it.at.latitude,
                "longitude" to it.at.longitude,
                "demand" to it.demand,
                "serviceSeconds" to it.service?.inWholeSeconds,
                "notBefore" to it.notBefore,
                "notAfter" to it.notAfter,
            )
        },
        "mode" to mode,
        "departureTime" to departureTime,
        "balance" to balance,
        "geometry" to geometry,
    )

    /** Closest points on a road. */
    public suspend fun nearest(
        at: GeoPoint,
        mode: TransportMode? = null,
        number: Int? = null,
    ): OamResponse<NearestResult> = get("routes/nearest", "at" to at, "mode" to mode, "number" to number)

    /** Zones reachable within each number of minutes in [contours]. */
    public suspend fun isochrone(
        center: GeoPoint,
        contours: List<Int>,
        mode: TransportMode? = null,
        /** Now when null. Counts when the service has rush hours. */
        departureTime: Instant? = null,
    ): OamResponse<List<Isochrone>> = send(
        Request.Builder().url(
            url(
                "routes/isochrone",
                query = listOf(
                    "center" to center,
                    "contours" to contours.joinToString(","),
                    "mode" to mode,
                    "departure_time" to departureTime,
                ),
            ),
        ),
    ) { data -> oamJson.decodeFromJsonElement<IsochroneCollection>(data).features.map { it.toIsochrone() } }

    // ── Maps and offline ────────────────────────────────────────────────────

    public suspend fun mapStyles(): OamResponse<List<MapStyleDescriptor>> = get("maps/styles")

    public suspend fun mapMetadata(): OamResponse<MapMetadata> = get("maps/metadata")

    /** Address of a MapLibre style. Holds the API key: do not share it. */
    public fun styleUrl(styleId: String = "light", lang: String? = null): String =
        url("maps/styles", styleId, query = listOf("lang" to lang, "key" to apiKey)).toString()

    /** Address of a map picture. Holds the API key: do not share it. */
    public fun staticMapUrl(
        center: GeoPoint,
        zoom: Double? = null,
        /** `<width>x<height>` in pixels, e.g. `600x400`. */
        size: String? = null,
        theme: StaticMapTheme? = null,
        format: StaticMapFormat? = null,
        /** 1 or 2, for dense screens. */
        scale: Int? = null,
        /** Of a WebP picture, 10 to 100. */
        quality: Int? = null,
        /** `latitude,longitude`, then a colour and a text if you want: `12.64,-8.0,#C4502A,A`. */
        markers: List<String> = emptyList(),
        path: List<GeoPoint> = emptyList(),
    ): String = url(
        "maps/static",
        query = listOf(
            "center" to center,
            "zoom" to zoom?.let(::plain),
            "size" to size,
            "theme" to theme,
            "format" to format,
            "scale" to scale,
            "quality" to quality,
            "markers" to markers.joinToString("|"),
            "path" to path.joinToString(";"),
            "key" to apiKey,
        ),
    ).toString()

    /** Address of the whole basemap. Holds the API key: do not share it. */
    public fun pmtilesUrl(): String = url("maps/tiles/basemap.pmtiles", query = listOf("key" to apiKey)).toString()

    /** Page listing the licences and the data sources. */
    public fun legalUrl(): String = root.newBuilder().encodedPath("/legal").build().toString()

    public suspend fun offlinePacks(): OamResponse<List<OfflinePack>> = get("maps/offline/packs")

    /** Address of the map of a pack. Holds the API key: do not share it. */
    public fun offlinePackDownloadUrl(id: String): String =
        url("maps/offline/packs", id, "download", query = listOf("key" to apiKey)).toString()

    /** Address of the SQLite search database of a pack. Holds the API key: do not share it. */
    public fun offlinePackSearchUrl(id: String): String =
        url("maps/offline/packs", id, "search", query = listOf("key" to apiKey)).toString()

    // ── Service ─────────────────────────────────────────────────────────────

    /** What this server can do; needs no key. */
    public suspend fun capabilities(): OamResponse<Capabilities> = get("capabilities")

    /** Whether the API answers; needs no key. */
    public suspend fun health(): OamResponse<HealthStatus> = get("health")

    // ── Transport ───────────────────────────────────────────────────────────

    /** [path] is written as it is; each of [segments] is one encoded segment. */
    private fun url(
        path: String,
        vararg segments: String,
        query: List<Pair<String, Any?>> = emptyList(),
    ): HttpUrl = root.newBuilder().addPathSegments(path).apply {
        segments.forEach(::addPathSegment)
        for ((name, value) in query) {
            val text = value?.toString()
            if (!text.isNullOrEmpty()) addQueryParameter(name, text)
        }
    }.build()

    private suspend inline fun <reified T> get(path: String, vararg query: Pair<String, Any?>): OamResponse<T> =
        get(url(path, query = query.asList()))

    private suspend inline fun <reified T> get(url: HttpUrl): OamResponse<T> =
        send(Request.Builder().url(url)) { oamJson.decodeFromJsonElement(it) }

    private suspend inline fun <reified T> post(
        path: String,
        vararg body: Pair<String, Any?>,
        noinline read: (JsonElement) -> T = { oamJson.decodeFromJsonElement(it) },
    ): OamResponse<T> = send(Request.Builder().url(url(path)).post(jsonOf(*body).toString().toRequestBody(jsonType)), read)

    private suspend fun <T> send(builder: Request.Builder, read: (JsonElement) -> T): OamResponse<T> {
        if (apiKey != null) builder.header("Authorization", "Bearer $apiKey")
        val request = builder.build()
        var attempt = 0
        while (true) {
            val answer = http.newCall(request).await()
            if (answer.isSuccessful) return answer.toResponse(read)
            if (answer.status != 429 && answer.status != 503 || attempt >= maxRetries) throw answer.toException()
            delay(retryDelay(answer.headers["Retry-After"], attempt))
            attempt++
        }
    }

    private companion object {
        val jsonType = "application/json".toMediaType()

        /** One pool of connections for every client that brings none. */
        val sharedHttpClient by lazy { OkHttpClient() }
    }
}

private inline fun <reified T> batch(data: JsonElement, field: String): List<BatchItem<T>> = data.jsonArray.map {
    val item = it.jsonObject
    val index = item.getValue("index").jsonPrimitive.int
    if (item.getValue("ok").jsonPrimitive.boolean) {
        BatchItem(index, value = oamJson.decodeFromJsonElement<T>(item.getValue(field)))
    } else {
        BatchItem(index, error = (item["error"] as? JsonPrimitive)?.contentOrNull ?: "UNKNOWN")
    }
}

/** As announced by the server, 10 seconds at most; else 200 ms, then twice as long each time. */
internal fun retryDelay(retryAfter: String?, attempt: Int): Duration {
    val announced = retryAfter?.trim()?.takeWhile { it in '0'..'9' }?.toDoubleOrNull() ?: 0.0
    return if (announced > 0) announced.coerceAtMost(10.0).seconds else (200 shl attempt).milliseconds
}

private class Answer(val status: Int, val headers: Headers, val body: String) {
    val isSuccessful get() = status in 200..299

    /** Null when the body is not a JSON object, e.g. the page of a proxy. */
    private val json: JsonObject? = try {
        oamJson.parseToJsonElement(body) as? JsonObject
    } catch (_: SerializationException) {
        null
    }

    fun <T> toResponse(read: (JsonElement) -> T): OamResponse<T> = try {
        val envelope = requireNotNull(json)
        OamResponse(
            data = read(requireNotNull(envelope["data"])),
            meta = OamMeta(envelope["meta"] as? JsonObject ?: JsonObject(emptyMap())),
            attribution = envelope["attribution"]?.let { oamJson.decodeFromJsonElement(it) } ?: emptyList(),
            requestId = envelope.text("requestId"),
        )
    } catch (error: RuntimeException) {
        // A page that is not JSON, or data of another shape.
        throw OamApiException(
            "INVALID_RESPONSE",
            "The address does not answer like OpenAfricaMaps.",
            status,
            requestId = json?.text("requestId"),
            cause = error,
        )
    }

    fun toException(): OamApiException {
        val error = json?.get("error") as? JsonObject
        return OamApiException(
            code = error?.text("code") ?: "HTTP_$status",
            message = error?.text("message") ?: "Request failed with HTTP $status",
            status = status,
            field = error?.text("field"),
            requestId = error?.text("requestId"),
            docs = error?.text("docs"),
        )
    }

    private fun JsonObject.text(name: String) = (get(name) as? JsonPrimitive)?.contentOrNull
}

/** Reads the answer on the threads of OkHttp. */
private suspend fun Call.await(): Answer = suspendCancellableCoroutine { waiting ->
    waiting.invokeOnCancellation { cancel() }
    enqueue(object : Callback {
        override fun onFailure(call: Call, e: IOException) = waiting.resumeWithException(e)

        override fun onResponse(call: Call, response: Response) {
            val answer = try {
                response.use { Answer(it.code, it.headers, it.body.string()) }
            } catch (error: IOException) {
                return waiting.resumeWithException(error)
            }
            waiting.resume(answer)
        }
    })
}
