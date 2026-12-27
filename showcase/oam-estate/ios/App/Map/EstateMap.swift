import EstateKit
import OpenAfricaMaps
import OpenAfricaMapsUI
import SwiftUI

/// Bamako, quand on ne sait rien d'autre.
let bamako = EstateKit.Point(12.6300, -7.9950)

struct Mark: Hashable {
  var id: String
  var point: EstateKit.Point
  var label: String?
  var strong = false
}

/// Commande la carte. Avant son premier dessin, il ne fait rien.
@MainActor
@Observable
final class MapHandle {
  fileprivate(set) var controller: OamMapController?
  var isReady: Bool { controller != nil }

  func show(_ points: [EstateKit.Point], bottom: CGFloat = 56) {
    controller?.fit(points.map(\.geo), padding: UIEdgeInsets(top: 56, left: 40, bottom: bottom, right: 40))
  }

  func move(to point: EstateKit.Point, zoom: Double = 16) { controller?.moveTo(point.geo, zoom: zoom) }

  /// Ouest, sud, est, nord.
  var visible: [Double]? { controller?.visibleBounds.map { [$0.west, $0.south, $0.east, $0.north] } }

  var center: EstateKit.Point? {
    controller?.visibleBounds.map { EstateKit.Point(($0.south + $0.north) / 2, ($0.west + $0.east) / 2) }
  }

  /// Le lieu sous un doigt, donné en points de la fenêtre. Le SDK n'a pas cette conversion : on la demande à MapLibre.
  func under(_ finger: CGPoint) -> EstateKit.Point? {
    guard let found = controller?.maplibre?.convert(finger, toCoordinateFrom: nil) else { return nil }
    return EstateKit.Point(found.latitude, found.longitude)
  }
}

/// La carte d'OpenAfricaMaps, aux couleurs de l'application. Avec `OamGuide`, le seul endroit qui connaît le SDK.
struct EstateMap: View {
  var handle: MapHandle
  var center = bamako
  var zoom = 12.0
  var marks: [Mark] = []
  var shapes: [EstateKit.Zone.Shape] = []
  var line: [EstateKit.Point] = []
  var me: EstateKit.Point?
  var onMark: ((String) -> Void)?
  var onTap: () -> Void = {}
  var onMoved: () -> Void = {}
  var onReady: () -> Void = {}
  @Environment(\.colorScheme) private var scheme
  @Environment(\.oam) private var client

  var body: some View {
    OamMap(
      client: client,
      center: center.geo,
      zoom: zoom,
      theme: scheme == .dark ? .dark : .light,
      lang: "fr",
      markers: marks.map { mark in
        OamMarker(
          id: mark.id, position: mark.point.geo, label: mark.label, color: (mark.strong ? Tint.banco : Tint.olive).hex(scheme),
          radius: mark.strong ? 11 : 7)
      },
      lines: line.count > 1 ? [OamLine(id: "trip", points: line.map(\.geo), color: Tint.banco.hex(scheme), width: 5)] : [],
      zones: shapes.map { shape in
        OamZone(id: shape.id, polygon: shape.polygon, color: Tint.olive.hex(scheme), opacity: scheme == .dark ? 0.22 : 0.14)
      },
      position: me?.geo,
      onReady: { controller in
        handle.controller = controller
        onReady()
      },
      onTap: { _ in onTap() },
      onMarkerTap: onMark.map { tapped in { (marker: OamMarker) in tapped(marker.id) } },
      onUserMove: onMoved
    )
  }
}

/// Chercher un lieu ou une adresse. `OamSearchField` impose sa loupe et son fond : on garde son moteur, `OamSuggester`.
struct PlaceField: View {
  var title: String
  var onPlace: (OwnPlace) -> Void
  @State private var text = ""
  @State private var found: [OamSuggestion] = []
  /// Le texte écrit par un choix, qui ne doit pas relancer une recherche.
  @State private var chosen: String?
  @State private var problem: String?
  @Environment(\.oam) private var client

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      Field(title, text: $text, error: problem).submitLabel(.search).autocorrectionDisabled()
      if !found.isEmpty {
        VStack(alignment: .leading, spacing: 0) {
          ForEach(Array(found.enumerated()), id: \.offset) { index, suggestion in
            if index > 0 { Rule() }
            Button {
              chosen = suggestion.name
              text = suggestion.name
              found = []
              onPlace(
                OwnPlace(
                  name: suggestion.name, point: EstateKit.Point(suggestion.position.latitude, suggestion.position.longitude),
                  detail: suggestion.detail ?? ""))
            } label: {
              HStack(spacing: 12) {
                SaxIcon(.location, size: 22).foregroundStyle(Tint.soft)
                VStack(alignment: .leading, spacing: 2) {
                  Text(suggestion.name).style(.strong)
                  if let detail = suggestion.detail { Text(detail).style(.small, .soft).lineLimit(1) }
                }
                Spacer(minLength: 0)
              }
              .padding(.horizontal, 14).padding(.vertical, 8).frame(minHeight: 56).contentShape(Rectangle())
            }
            .buttonStyle(Press())
          }
        }
        .boxed()
      }
    }
    // Recommence, et annule la recherche en cours, quand le texte change.
    .task(id: text) { await search() }
  }

  private func search() async {
    guard text != chosen else { return }
    chosen = nil
    var suggester = OamSuggester(client: client)
    suggester.near = bamako.geo
    suggester.country = "ml"
    suggester.lang = "fr"
    do {
      let next = try await suggester.suggestions(for: text)
      guard !Task.isCancelled else { return }
      found = next
      problem = nil
    } catch {
      guard !Task.isCancelled else { return }
      found = []
      problem = error is URLError ? "La recherche d'adresses attend le réseau." : "La recherche d'adresses ne répond pas."
    }
  }
}

extension EstateKit.Point {
  fileprivate var geo: LatLng { LatLng(latitude, longitude) }
}

extension EstateKit.Zone.Shape {
  /// Les anneaux du SDK sont en `[longitude, latitude]`, comme en GeoJSON.
  fileprivate var polygon: GeoPolygon {
    GeoPolygon(coordinates: ([outline] + holes).map { ring in ring.map { [$0.longitude, $0.latitude] } })
  }
}

private struct ClientKey: EnvironmentKey {
  static let defaultValue = OamClient(baseUrl: Setup.maps, apiKey: Setup.mapsKey)
}

extension EnvironmentValues {
  var oam: OamClient {
    get { self[ClientKey.self] }
    set { self[ClientKey.self] = newValue }
  }
}
