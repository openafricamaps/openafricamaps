import Foundation

private let metersPerDegree = 111_195.0

/// Local plane in metres: exact enough at the scale of a street.
func offsetMeters(_ from: LatLng, _ to: LatLng) -> (x: Double, y: Double) {
  let midLatitude = (from.latitude + to.latitude) / 2 * (.pi / 180)
  return (
    x: (to.longitude - from.longitude) * metersPerDegree * cos(midLatitude),
    y: (to.latitude - from.latitude) * metersPerDegree
  )
}

/// Metres between two close positions, in a straight line.
package func distanceMeters(_ a: LatLng, _ b: LatLng) -> Double {
  let (x, y) = offsetMeters(a, b)
  return hypot(x, y)
}

/// Degrees clockwise from north.
func bearingDegrees(_ a: LatLng, _ b: LatLng) -> Double {
  let (x, y) = offsetMeters(a, b)
  return (atan2(x, y) * 180 / .pi + 360).truncatingRemainder(dividingBy: 360)
}

func angleBetween(_ a: Double, _ b: Double) -> Double {
  let gap = abs(a - b).truncatingRemainder(dividingBy: 360)
  return gap > 180 ? 360 - gap : gap
}

func interpolate(_ a: LatLng, _ b: LatLng, _ t: Double) -> LatLng {
  LatLng(
    a.latitude + t * (b.latitude - a.latitude),
    a.longitude + t * (b.longitude - a.longitude)
  )
}

func clamp(_ value: Double, _ low: Double, _ high: Double) -> Double {
  min(high, max(low, value))
}
