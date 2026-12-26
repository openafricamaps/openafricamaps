#if os(iOS)
  import OpenAfricaMaps
  import SwiftUI

  /// The OpenAfricaMaps map.
  ///
  /// Describe what it shows, and change it to change the map:
  ///
  /// ```swift
  /// OamMap(
  ///   client: oam,
  ///   center: LatLng(12.6392, -8.0028),
  ///   markers: places.map { OamMarker(id: $0.id, position: $0.location) },
  ///   lines: route.map { [OamLine(id: "route", points: $0.geometry.points)] } ?? [],
  ///   onMarkerTap: { open($0.id) }
  /// )
  /// ```
  public struct OamMap: View {
    let client: OamClient
    let center: LatLng
    let zoom: Double
    let theme: OamMapTheme
    let lang: String?
    let style: String?
    let markers: [OamMarker]
    let lines: [OamLine]
    let zones: [OamZone]
    let position: LatLng?
    let positionColor: String
    let showCredits: Bool
    let onReady: ((OamMapController) -> Void)?
    let onTap: ((LatLng) -> Void)?
    let onLongPress: ((LatLng) -> Void)?
    let onMarkerTap: ((OamMarker) -> Void)?
    let onUserMove: (() -> Void)?

    /// - Parameters:
    ///   - center: applies, like `zoom`, when the map opens; then use the
    ///     controller given to `onReady`.
    ///   - lang: language of the names on the map, e.g. `fr`.
    ///   - style: a MapLibre style, as JSON, shown instead of the one of the
    ///     server: the result of `OfflineArea.style()` for a map without a
    ///     network. `theme` still chooses the colours of what is drawn over it.
    ///   - position: where the user is, drawn as a dot. The map does not read
    ///     the GPS itself.
    ///   - showCredits: the licence of the map data requires its credits to stay
    ///     visible. Pass `false` only to show `OamCredits` elsewhere, clear of
    ///     your own views.
    ///   - onUserMove: the user moved the map by hand: stop following their
    ///     position.
    public init(
      client: OamClient,
      center: LatLng,
      zoom: Double = 13,
      theme: OamMapTheme = .light,
      lang: String? = nil,
      style: String? = nil,
      markers: [OamMarker] = [],
      lines: [OamLine] = [],
      zones: [OamZone] = [],
      position: LatLng? = nil,
      positionColor: String = "#2563EB",
      showCredits: Bool = true,
      onReady: ((OamMapController) -> Void)? = nil,
      onTap: ((LatLng) -> Void)? = nil,
      onLongPress: ((LatLng) -> Void)? = nil,
      onMarkerTap: ((OamMarker) -> Void)? = nil,
      onUserMove: (() -> Void)? = nil
    ) {
      self.client = client
      self.center = center
      self.zoom = zoom
      self.theme = theme
      self.lang = lang
      self.style = style
      self.markers = markers
      self.lines = lines
      self.zones = zones
      self.position = position
      self.positionColor = positionColor
      self.showCredits = showCredits
      self.onReady = onReady
      self.onTap = onTap
      self.onLongPress = onLongPress
      self.onMarkerTap = onMarkerTap
      self.onUserMove = onUserMove
    }

    public var body: some View {
      ZStack(alignment: .bottomLeading) {
        // The map goes under the system bars; the credits stay clear of them.
        MapCanvas(map: self).ignoresSafeArea()
        if showCredits {
          OamCredits(client: client, dark: theme.isDark).padding(8)
        }
      }
    }
  }

  /// Who made the map; a tap opens the licences. See `showCredits` of `OamMap`.
  public struct OamCredits: View {
    private let client: OamClient
    private let dark: Bool

    public init(client: OamClient, dark: Bool = false) {
      self.client = client
      self.dark = dark
    }

    public var body: some View {
      Link(destination: client.legalUrl()) {
        Text(verbatim: "© OpenStreetMap · OpenAfricaMaps")
          .font(.caption2)
          .foregroundColor(
            dark
              ? Color(red: 0.93, green: 0.9, blue: 0.89) : Color(red: 0.14, green: 0.11, blue: 0.1)
          )
          .padding(.horizontal, 8)
          .padding(.vertical, 4)
          .background(
            dark
              ? Color(red: 0.09, green: 0.07, blue: 0.06).opacity(0.86)
              : Color(red: 1, green: 0.99, blue: 0.97).opacity(0.9),
            in: RoundedRectangle(cornerRadius: 6)
          )
      }
    }
  }
#endif
