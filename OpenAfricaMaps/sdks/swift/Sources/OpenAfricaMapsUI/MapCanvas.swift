#if os(iOS)
  import CoreLocation
  // The headers of MapLibre do not say that everything runs on the main thread.
  @preconcurrency import MapLibre
  import OpenAfricaMaps
  import SwiftUI
  import UIKit

  /// MapLibre Native inside SwiftUI, with what `OamMap` draws over the map.
  struct MapCanvas: UIViewRepresentable {
    let map: OamMap

    func makeCoordinator() -> Coordinator { Coordinator(map) }

    func makeUIView(context: Context) -> MLNMapView {
      let view: MLNMapView
      switch MapSource(map).usable(for: map) {
      case .json(let style): view = MLNMapView(frame: .zero, styleJSON: style)
      case .url(let url): view = MLNMapView(frame: .zero, styleURL: url)
      }
      view.setCenter(map.center.coordinate, zoomLevel: map.zoom, animated: false)
      view.compassView.isHidden = true
      view.logoView.isHidden = true
      // Replaced by `OamCredits`, which look the same everywhere.
      view.attributionButton.isHidden = true
      context.coordinator.attach(to: view)
      return view
    }

    func updateUIView(_ view: MLNMapView, context: Context) {
      context.coordinator.update(map, view)
    }

    static func dismantleUIView(_ view: MLNMapView, coordinator: Coordinator) {
      view.delegate = nil
    }

    // MARK: -

    @MainActor
    final class Coordinator: NSObject {
      private var map: OamMap
      private var source: MapSource
      /// Empty while a style loads: the drawings of the previous one are gone.
      private var sources: [String: MLNShapeSource] = [:]
      private var announced = false
      /// Names of the images that the style has; nil for a picture without image.
      private var images: [OamIcon: String?] = [:]

      init(_ map: OamMap) {
        self.map = map
        source = MapSource(map)
      }

      func attach(to view: MLNMapView) {
        view.delegate = self
        let tap = UITapGestureRecognizer(target: self, action: #selector(tapped))
        // A double tap zooms: it is not two taps.
        for known in view.gestureRecognizers ?? [] {
          if let known = known as? UITapGestureRecognizer, known.numberOfTapsRequired > 1 {
            tap.require(toFail: known)
          }
        }
        view.addGestureRecognizer(tap)
        view.addGestureRecognizer(
          UILongPressGestureRecognizer(target: self, action: #selector(pressed)))
      }

      func update(_ new: OamMap, _ view: MLNMapView) {
        let old = map
        map = new
        let newSource = MapSource(new)
        if newSource != source {
          source = newSource
          sources = [:]
          images = [:]
          switch newSource.usable(for: new) {
          case .json(let style): view.styleJSON = style
          case .url(let url): view.styleURL = url
          }
          return
        }
        if old.zones != new.zones { set(.zones) }
        if old.lines != new.lines { set(.lines) }
        if old.markers != new.markers {
          if let style = view.style { addImages(to: style) }
          set(.markers)
        }
        if old.position != new.position || old.positionColor != new.positionColor {
          set(.position)
        }
      }

      // ── Drawings ────────────────────────────────────────────────────────

      private enum Drawing: String, CaseIterable {
        case zones = "oam-sdk-zones"
        case lines = "oam-sdk-lines"
        case markers = "oam-sdk-markers"
        case position = "oam-sdk-position"
      }

      private func shape(_ drawing: Drawing) -> MLNShape? {
        let data =
          switch drawing {
          case .zones: MapDrawing.zones(map.zones)
          case .lines: MapDrawing.lines(map.lines)
          case .markers: MapDrawing.markers(map.markers) { images[$0] ?? nil }
          case .position: MapDrawing.position(map.position, color: map.positionColor)
          }
        return try? MLNShape(data: data, encoding: String.Encoding.utf8.rawValue)
      }

      private func set(_ drawing: Drawing) {
        sources[drawing.rawValue]?.shape = shape(drawing)
      }

      private func addImages(to style: MLNStyle) {
        for icon in Set(map.markers.compactMap(\.icon)) where images[icon] == nil {
          guard let image = Self.image(of: icon) else {
            images.updateValue(nil, forKey: icon)
            continue
          }
          let name = "oam-sdk-image-\(images.count)"
          style.setImage(image, forName: name)
          images.updateValue(name, forKey: icon)
        }
      }

      private static func image(of icon: OamIcon) -> UIImage? {
        switch icon.source {
        case .ready(let name):
          // Coloured by the map engine, as every template image.
          markerIcons[name].flatMap { Data(base64Encoded: $0) }
            .flatMap { UIImage(data: $0, scale: 2) }?
            .withRenderingMode(.alwaysTemplate)
        case .named(let name): UIImage(named: name).flatMap { resized($0, to: icon.size) }
        case .data(let data): UIImage(data: data).flatMap { resized($0, to: icon.size) }
        }
      }

      /// At its final size: the map engine makes large pictures look jagged.
      private static func resized(_ image: UIImage, to side: Double) -> UIImage? {
        let longest = max(image.size.width, image.size.height)
        guard longest > 0, side > 0 else { return nil }
        let scale = side / longest
        let size = CGSize(width: image.size.width * scale, height: image.size.height * scale)
        return UIGraphicsImageRenderer(size: size).image { _ in
          image.draw(in: CGRect(origin: .zero, size: size))
        }.withRenderingMode(.alwaysOriginal)
      }

      private func draw(in style: MLNStyle) {
        images = [:]
        addImages(to: style)
        for drawing in Drawing.allCases where style.source(withIdentifier: drawing.rawValue) == nil
        {
          let source = MLNShapeSource(
            identifier: drawing.rawValue, shape: shape(drawing), options: nil)
          style.addSource(source)
          sources[drawing.rawValue] = source
          for layer in layers(drawing, source) { style.addLayer(layer) }
        }
      }

      private func layers(_ drawing: Drawing, _ source: MLNSource) -> [MLNStyleLayer] {
        let name = drawing.rawValue
        let outline = constant(map.theme.isDark ? UIColor(rgb: 0x16110F) : .white)
        let color = NSExpression(mglJSONObject: ["to-color", ["get", "color"]])
        let round = constant("round")

        switch drawing {
        case .zones:
          let fill = MLNFillStyleLayer(identifier: name, source: source)
          fill.fillColor = color
          fill.fillOpacity = NSExpression(forKeyPath: "opacity")
          let edge = MLNLineStyleLayer(identifier: "\(name)-outline", source: source)
          edge.lineColor = color
          edge.lineWidth = constant(2)
          return [fill, edge]

        case .lines:
          let edge = MLNLineStyleLayer(identifier: "\(name)-outline", source: source)
          edge.lineColor = outline
          edge.lineWidth = NSExpression(mglJSONObject: ["+", ["get", "width"], 4])
          let line = MLNLineStyleLayer(identifier: name, source: source)
          line.lineColor = color
          line.lineWidth = NSExpression(forKeyPath: "width")
          for layer in [edge, line] {
            layer.lineCap = round
            layer.lineJoin = round
          }
          return [edge, line]

        case .markers:
          let dot = MLNCircleStyleLayer(identifier: name, source: source)
          dot.circleColor = color
          dot.circleRadius = NSExpression(forKeyPath: "dot")
          dot.circleStrokeColor = outline
          dot.circleStrokeWidth = NSExpression(forKeyPath: "edge")
          let icon = MLNSymbolStyleLayer(identifier: "\(name)-icon", source: source)
          icon.iconImageName = NSExpression(forKeyPath: "icon")
          icon.iconScale = NSExpression(forKeyPath: "scale")
          icon.iconColor = NSExpression(mglJSONObject: ["to-color", ["get", "ink"]])
          // Apart: one layer cannot hold both images to colour and pictures.
          let picture = MLNSymbolStyleLayer(identifier: "\(name)-picture", source: source)
          picture.iconImageName = NSExpression(forKeyPath: "picture")
          picture.iconScale = NSExpression(forKeyPath: "scale")
          for layer in [icon, picture] {
            layer.iconAllowsOverlap = constant(true)
            layer.iconIgnoresPlacement = constant(true)
          }
          let label = MLNSymbolStyleLayer(identifier: "\(name)-label", source: source)
          label.text = NSExpression(forKeyPath: "label")
          label.textFontNames = constant(["Noto Sans Medium"])
          label.textFontSize = constant(13)
          label.textAnchor = constant("top")
          // Just under the point, whatever its size.
          label.textOffset = NSExpression(mglJSONObject: [
            "interpolate", ["linear"], ["get", "radius"],
            0, ["literal", [0, 0.28]],
            130, ["literal", [0, 10.28]],
          ])
          label.textColor = constant(
            map.theme.isDark ? UIColor(rgb: 0xEDE6E4) : UIColor(rgb: 0x241C19))
          label.textHaloColor = outline
          label.textHaloWidth = constant(1.5)
          return [dot, icon, picture, label]

        case .position:
          let halo = MLNCircleStyleLayer(identifier: "\(name)-halo", source: source)
          halo.circleColor = color
          halo.circleRadius = constant(18)
          halo.circleOpacity = constant(0.2)
          let dot = MLNCircleStyleLayer(identifier: name, source: source)
          dot.circleColor = color
          dot.circleRadius = constant(7)
          dot.circleStrokeColor = constant(UIColor.white)
          dot.circleStrokeWidth = constant(3)
          return [halo, dot]
        }
      }

      private func constant(_ value: Any) -> NSExpression { NSExpression(forConstantValue: value) }

      // ── Touches ─────────────────────────────────────────────────────────

      @objc private func tapped(_ gesture: UITapGestureRecognizer) {
        guard gesture.state == .ended, let view = gesture.view as? MLNMapView else { return }
        let point = gesture.location(in: view)
        let position = LatLng(view.convert(point, toCoordinateFrom: view))
        if let onMarkerTap = map.onMarkerTap, let marker = marker(at: point, position, view) {
          return onMarkerTap(marker)
        }
        map.onTap?(position)
      }

      /// The closest marker under the finger, which is wider than a point.
      private func marker(at point: CGPoint, _ position: LatLng, _ view: MLNMapView) -> OamMarker? {
        let finger = CGRect(x: point.x - 12, y: point.y - 12, width: 24, height: 24)
        let ids = view.visibleFeatures(
          in: finger, styleLayerIdentifiers: [
            Drawing.markers.rawValue, "\(Drawing.markers.rawValue)-icon",
            "\(Drawing.markers.rawValue)-picture",
          ]
        ).compactMap { $0.identifier as? String }
        return map.markers.filter { ids.contains($0.id) }.min {
          distanceMeters($0.position, position) < distanceMeters($1.position, position)
        }
      }

      @objc private func pressed(_ gesture: UILongPressGestureRecognizer) {
        guard gesture.state == .began, let view = gesture.view as? MLNMapView else { return }
        map.onLongPress?(
          LatLng(view.convert(gesture.location(in: view), toCoordinateFrom: view)))
      }
    }
  }

  extension MapCanvas.Coordinator: @preconcurrency MLNMapViewDelegate {
    func mapView(_ mapView: MLNMapView, didFinishLoading style: MLNStyle) {
      draw(in: style)
      if !announced {
        announced = true
        map.onReady?(OamMapController(mapView))
      }
    }

    func mapView(
      _ mapView: MLNMapView, regionWillChangeWith reason: MLNCameraChangeReason, animated: Bool
    ) {
      let byHand: MLNCameraChangeReason = [
        .gesturePan, .gesturePinch, .gestureRotate, .gestureZoomIn, .gestureZoomOut,
        .gestureOneFingerZoom, .gestureTilt,
      ]
      if !reason.isDisjoint(with: byHand) { map.onUserMove?() }
    }
  }

  /// Where the style of the map comes from.
  private enum MapSource: Equatable {
    case json(String)
    case url(URL)

    @MainActor
    init(_ map: OamMap) {
      self =
        map.style.map(MapSource.json)
        ?? .url(map.client.styleUrl(map.theme.rawValue, lang: map.lang))
    }

    /// The style of the server when the JSON is not valid: MapLibre would stop
    /// the app.
    @MainActor
    func usable(for map: OamMap) -> MapSource {
      guard case .json(let style) = self,
        (try? JSONDecoder().decode(OamJSON.self, from: Data(style.utf8)))?.object == nil
      else { return self }
      return .url(map.client.styleUrl(map.theme.rawValue, lang: map.lang))
    }
  }

  extension UIColor {
    fileprivate convenience init(rgb: Int) {
      self.init(
        red: CGFloat(rgb >> 16 & 0xFF) / 255, green: CGFloat(rgb >> 8 & 0xFF) / 255,
        blue: CGFloat(rgb & 0xFF) / 255, alpha: 1)
    }
  }
#endif
