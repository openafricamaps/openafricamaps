#if os(iOS)
  import CoreLocation
  import MapLibre
  import OpenAfricaMaps
  import UIKit

  /// Moves the camera of an `OamMap`. Does nothing once the map is closed.
  @MainActor
  public final class OamMapController {
    /// The view of MapLibre Native, for what is missing here.
    public private(set) weak var maplibre: MLNMapView?

    init(_ maplibre: MLNMapView) {
      self.maplibre = maplibre
    }

    /// - Parameters:
    ///   - heading: direction at the top of the screen, in degrees.
    ///   - pitch: 0 to look straight down, up to 60.
    ///   - duration: in seconds.
    public func moveTo(
      _ position: LatLng, zoom: Double = 15, heading: Double = 0, pitch: Double = 0,
      duration: TimeInterval = 0.6
    ) {
      guard let maplibre, position.isValid else { return }
      let camera = MLNMapCamera(
        lookingAtCenter: position.coordinate,
        altitude: MLNAltitudeForZoomLevel(
          zoom, CGFloat(pitch), position.latitude, maplibre.bounds.size),
        pitch: CGFloat(pitch),
        heading: heading)
      maplibre.setCamera(
        camera, withDuration: duration,
        animationTimingFunction: CAMediaTimingFunction(name: .easeInEaseOut))
    }

    /// Shows all of `points`, away from the edges by `padding`.
    public func fit(
      _ points: [LatLng],
      padding: UIEdgeInsets = UIEdgeInsets(top: 48, left: 48, bottom: 48, right: 48),
      animated: Bool = true
    ) {
      let points = points.filter(\.isValid)
      guard let maplibre, let box = BoundingBox(around: points) else { return }
      if box.west == box.east && box.south == box.north {
        return moveTo(points[0], duration: animated ? 0.6 : 0)
      }
      maplibre.setVisibleCoordinateBounds(
        MLNCoordinateBounds(
          sw: CLLocationCoordinate2D(latitude: box.south, longitude: box.west),
          ne: CLLocationCoordinate2D(latitude: box.north, longitude: box.east)),
        edgePadding: padding, animated: animated, completionHandler: nil)
    }

    public func zoomBy(_ levels: Double) {
      guard let maplibre else { return }
      maplibre.setZoomLevel(maplibre.zoomLevel + levels, animated: true)
    }

    /// What the screen shows; nil once the map is closed.
    public var visibleBounds: BoundingBox? {
      guard let bounds = maplibre?.visibleCoordinateBounds else { return nil }
      return BoundingBox(
        west: bounds.sw.longitude, south: bounds.sw.latitude,
        east: bounds.ne.longitude, north: bounds.ne.latitude)
    }
  }

  extension LatLng {
    var coordinate: CLLocationCoordinate2D {
      CLLocationCoordinate2D(latitude: latitude, longitude: longitude)
    }

    init(_ coordinate: CLLocationCoordinate2D) {
      self.init(coordinate.latitude, coordinate.longitude)
    }
  }
#endif
