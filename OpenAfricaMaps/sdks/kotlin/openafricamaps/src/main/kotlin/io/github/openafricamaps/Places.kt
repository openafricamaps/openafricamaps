package io.github.openafricamaps

import kotlin.time.Instant
import kotlinx.serialization.Serializable

// ── Requests ────────────────────────────────────────────────────────────────

/** One item of `geocodeBatch()`. */
public data class GeocodeQuery(
    val q: String,
    val country: String? = null,
    val lang: String? = null,
    val at: GeoPoint? = null,
    val limit: Int? = null,
)

/** What `reverse()` adds to its answer. */
public enum class ReverseDetail {
    /** The street, in `address`. */
    ADDRESS,
    ;

    override fun toString(): String = name.lowercase()
}

// ── Answers ─────────────────────────────────────────────────────────────────

@Serializable
public data class GeocodeAddress(
    val houseNumber: String? = null,
    val road: String? = null,
    val neighbourhood: String? = null,
    val suburb: String? = null,
    val city: String? = null,
    val municipality: String? = null,
    val county: String? = null,
    val state: String? = null,
    val country: String? = null,
    val countryCode: String? = null,
    val postcode: String? = null,
)

@Serializable
public data class GeocodeResult(
    /** `local`: areas and localities; `osm`: streets and places. */
    val source: String,
    /** `country`, `admin_area`, `locality` or `plus_code`; the OSM type otherwise. */
    val type: String,
    val id: String? = null,
    /** Short label. For a `plus_code` result, the full code. */
    val name: String,
    /** Label with its surroundings, e.g. "Rue 14, Hamdallaye, Bamako". */
    val displayName: String? = null,
    val countryCode: String? = null,
    /** Null for an area whose centre is unknown. */
    val location: GeoPoint? = null,
    /** 0 to 1; null for `osm` results, which have no comparable score. */
    val confidence: Double? = null,
    val address: GeocodeAddress? = null,
    /** `autocomplete()` only: where the query matches, in [label]. */
    val matchedSubstrings: List<MatchedSubstring> = emptyList(),
) {
    val label: String get() = displayName ?: name
}

@Serializable
public data class MatchedSubstring(val offset: Int, val length: Int)

/** One item of a batch, in the order sent: either [value] or [error] is set. */
public data class BatchItem<out T>(val index: Int, val value: T? = null, val error: String? = null) {
    val ok: Boolean get() = error == null
}

@Serializable
public data class SearchResult(
    val places: List<Place> = emptyList(),
    val addresses: List<GeocodeResult> = emptyList(),
)

@Serializable
public data class PlusCodePair(val global: String, val local: String)

@Serializable
public data class StreetAddress(
    val road: String? = null,
    val houseNumber: String? = null,
    val postcode: String? = null,
    val displayName: String? = null,
)

/** A well-known place near a point. */
@Serializable
public data class Landmark(
    val id: String,
    val name: String,
    val category: String? = null,
    val distanceMeters: Double,
    /** Where the point is, seen from the landmark (`N`, `NE`…); null when they coincide. */
    val direction: String? = null,
)

@Serializable
public data class ReverseGeocodeResult(
    val country: CountryRef,
    /** From the widest area to the deepest one. */
    val breadcrumb: List<Area> = emptyList(),
    val locality: LocalityRef? = null,
    /** Best-known place within 500 m. */
    val landmark: Landmark? = null,
    /** Spoken-style address, e.g. "À 40 m au nord de Pharmacie X, Bolibana, Bamako". */
    val humanAddress: String,
    val plusCode: PlusCodePair,
    /** `POLYGON`, `VORONOI` or `NEAREST`: how the locality was found. */
    val resolution: String,
    /** Only when asked for; null when no street is known nearby. */
    val address: StreetAddress? = null,
)

/** One piece of a written address. */
@Serializable
public data class AddressPart(
    /** As it was written. */
    val text: String,
    /**
     * `plus_code`, `street`, `landmark`, `locality`, `area`, `country`, `detail`
     * (door or flat number, kept as written) or `unknown`.
     */
    val type: String,
    /**
     * `CONFIRMED`; `CORRECTED`: found under another spelling, in [name];
     * `AMBIGUOUS`: several places bear this name; `NOT_FOUND`; `NOT_CHECKED`:
     * door numbers are on no map.
     */
    val status: String,
    /** Name on the map. */
    val name: String? = null,
    val location: GeoPoint? = null,
)

@Serializable
public data class AddressValidationResult(
    /** `CONFIRMED`, `TO_CONFIRM` (show [suggestedAddress] and ask the person) or `NOT_FOUND`. */
    val verdict: String,
    /** What [location] is the position of: a type of [AddressPart]. */
    val precision: String? = null,
    val confirmedParts: Int,
    val checkedParts: Int,
    val suggestedAddress: String? = null,
    val location: GeoPoint? = null,
    /** Same answer as `reverse()`; null outside the installed countries. */
    val place: ReverseGeocodeResult? = null,
    val parts: List<AddressPart> = emptyList(),
)

@Serializable
public data class PlusCodeResult(
    /** Full code, e.g. "7C4HJXQW+MV". */
    val code: String,
    /** Only with `near`: "JXQW+MV", to write next to the name of the town. */
    val shortCode: String? = null,
    /** Centre of the square. */
    val location: GeoPoint,
    val bbox: GeoBounds,
)

@Serializable
public data class CategoryRef(
    val id: String,
    val name: String,
    /** Value of the `category` filter. */
    val slug: String,
    val icon: String? = null,
)

@Serializable
public data class Category(
    val id: String,
    val name: String,
    /** Value of the `category` filter. */
    val slug: String,
    val icon: String? = null,
    val description: String? = null,
    val parentId: String? = null,
)

@Serializable
public data class Contact(val phone: String? = null, val website: String? = null)

@Serializable
public data class AreaRef(val id: String, val name: String, val level: Int, val localType: String? = null)

@Serializable
public data class LocalityRef(
    val id: String,
    val name: String,
    val kind: String,
    /** Set by `reverse()` only. */
    val distanceMeters: Double? = null,
)

/** Where a place is, by name. */
@Serializable
public data class PlaceGeography(
    val country: CountryRef? = null,
    val area: AreaRef? = null,
    val locality: LocalityRef? = null,
)

@Serializable
public data class OsmRef(val type: String, val id: Long, val url: String)

@Serializable
public data class Place(
    /** OSM identity ("n123", "w456", "r789") for a place of OpenStreetMap. */
    val id: String,
    val name: String,
    val location: GeoPoint,
    val address: String? = null,
    val category: CategoryRef? = null,
    val contact: Contact = Contact(),
    /** Raw OpenStreetMap `opening_hours` value. */
    val openingHours: String? = null,
    /** Null when the opening hours are unknown. */
    val isOpenNow: Boolean? = null,
    val geo: PlaceGeography = PlaceGeography(),
    /** Null for a place added by the operator. */
    val osm: OsmRef? = null,
    /** Every OSM tag of the element. */
    val tags: Map<String, String> = emptyMap(),
    /** Only when the search has a position or a route. */
    val distanceMeters: Double? = null,
    /** When this place was last read from its source. */
    val updatedAt: Instant? = null,
)

@Serializable
public data class PlacesAggregateResult(
    val total: Int,
    /** Most frequent first. */
    val categories: List<CategoryCount> = emptyList(),
)

/** A null [slug] groups the places without a category. */
@Serializable
public data class CategoryCount(val slug: String? = null, val name: String? = null, val count: Int)

// ── Regions ─────────────────────────────────────────────────────────────────

@Serializable
public data class CountryRef(val code: String, val name: String)

@Serializable
public data class Country(
    /** ISO 3166-1 alpha-2, upper case. */
    val code: String,
    val iso3: String? = null,
    val name: String,
    val status: String,
    /** Date of the OpenStreetMap data served for this country. */
    val osmDataTimestamp: Instant? = null,
    val timezone: String? = null,
    val defaultLocale: String? = null,
    val map: CountryMap = CountryMap(),
    /** What this country calls each level: "Région", "Cercle"… */
    val levelLabels: List<LevelLabel> = emptyList(),
)

@Serializable
public data class CountryMap(val center: GeoPoint? = null, val defaultZoom: Double? = null)

@Serializable
public data class LevelLabel(val level: Int, val singular: String, val plural: String)

@Serializable
public data class Area(
    val id: String,
    val name: String,
    val slug: String,
    /** 1 (widest) to 4. */
    val level: Int,
    val localType: String? = null,
    val countryCode: String? = null,
    val parentId: String? = null,
    /** Set by `area()` only: from the widest area to this one, included. */
    val breadcrumb: List<Area> = emptyList(),
)

@Serializable
public data class Locality(
    val id: String,
    val name: String,
    val slug: String,
    /** CITY, TOWN, VILLAGE, HAMLET, SUBURB, QUARTER or NEIGHBOURHOOD. */
    val kind: String,
    val countryCode: String? = null,
    val areaId: String? = null,
    val location: GeoPoint? = null,
    /** Empty unless asked for with `geometry = true`. */
    @Serializable(PolygonsSerializer::class)
    val boundary: List<GeoPolygon> = emptyList(),
    /** True when the boundary is an estimate, not an official one. */
    val boundaryIsApproximate: Boolean = false,
)

/** A point of `geofence()`. */
public data class GeofencePoint(val location: GeoPoint, val id: String? = null)

/** A zone of `geofence()`. */
public sealed interface GeofenceZone {
    public val id: String

    /** An administrative area, by id or slug. */
    public data class Area(override val id: String, val area: String) : GeofenceZone

    public data class Polygon(override val id: String, val polygon: GeoPolygon) : GeofenceZone

    /** 5,000 m when [radiusMeters] is null; 50,000 at most. */
    public data class Circle(
        override val id: String,
        val center: GeoPoint,
        val radiusMeters: Int? = null,
    ) : GeofenceZone
}

@Serializable
public data class GeofenceResult(
    /** `id` of the point, or its position in the list. */
    val point: String,
    /** Ids of the zones that contain it. */
    val inside: List<String> = emptyList(),
    /** Closest zone when it is in none, and the way to its edge. */
    val nearest: NearestZone? = null,
)

@Serializable
public data class NearestZone(val zone: String, val distanceMeters: Double)

@Serializable
public data class TimeZoneResult(
    /** IANA name, e.g. "Africa/Bamako". */
    val timeZone: String,
    val name: String,
    val utcOffsetMinutes: Int,
    /** Local date and time with its offset. */
    val localTime: String,
    val country: CountryRef,
)

// ── Maps and service ────────────────────────────────────────────────────────

@Serializable
public data class OfflinePack(
    val id: String,
    val name: String,
    val countryCode: String? = null,
    val bbox: GeoBounds,
    val maxzoom: Double,
    val sizeBytes: Long,
    val sha256: String,
    val createdAt: Instant,
    /** SQLite search database; null for packs built before it existed. */
    val search: OfflineSearchFile? = null,
)

@Serializable
public data class OfflineSearchFile(val sizeBytes: Long, val sha256: String, val schemaVersion: Int = 1)

@Serializable
public data class MapStyleDescriptor(
    val id: String,
    val name: String,
    val description: String = "",
    val url: String,
)

/** Tile addresses, for apps that build their own style. */
@Serializable
public data class MapMetadata(
    val stylesUrl: String? = null,
    val basemap: Basemap,
    /** Administrative boundaries. */
    val overlay: Overlay,
    val glyphs: String,
    val sprites: String,
    /** Countries served. */
    val coverage: Coverage = Coverage(),
) {
    @Serializable
    public data class Basemap(
        /** URL template with `{z}`, `{x}` and `{y}`. */
        val tiles: String,
        /** `oam` or `protomaps`. */
        val provider: String,
        /** `openmaptiles` or `protomaps-v4`. */
        val schema: String,
        val maxzoom: Double,
        /** Null until the first basemap is built. */
        val version: String? = null,
        val bbox: GeoBounds? = null,
    )

    @Serializable
    public data class Overlay(val tiles: String, val layers: List<String> = emptyList())

    @Serializable
    public data class Coverage(
        /** ISO codes. */
        val countries: List<String> = emptyList(),
    )
}

/** What this server can do. */
@Serializable
public data class Capabilities(
    val version: String,
    /** False when the operator switched it off; absent when this server does not know it. */
    val features: Map<String, Boolean> = emptyMap(),
    /** Travel modes with an engine of their own; null on older servers. */
    @Serializable(ModesSerializer::class)
    val modes: List<TransportMode>? = null,
) {
    /** False only when the operator switched the feature off. */
    public fun has(feature: String): Boolean = features[feature] != false
}

@Serializable
public data class HealthStatus(val status: String, val timestamp: String? = null)

/** Themes of `staticMapUrl()`. */
public enum class StaticMapTheme {
    LIGHT,
    DARK,
    ;

    override fun toString(): String = name.lowercase()
}

public enum class StaticMapFormat {
    SVG,
    PNG,
    WEBP,
    ;

    override fun toString(): String = name.lowercase()
}
