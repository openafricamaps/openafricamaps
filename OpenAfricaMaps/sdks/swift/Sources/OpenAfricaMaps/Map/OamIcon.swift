import Foundation

/// What a marker shows: a ready-made icon inside its dot, such as `.shop`, or
/// your own picture in place of the dot.
public struct OamIcon: Hashable, Sendable {
  package enum Source: Hashable, Sendable {
    case ready(String)
    case named(String)
    case data(Data)
  }

  package let source: Source
  package let size: Double

  private init(_ source: Source, size: Double = 0) {
    self.source = source
    self.size = size
  }

  private init(ready name: String) { self.init(.ready(name)) }

  /// A picture of the main bundle, such as one of its asset catalog. `size` is
  /// its longest side, in points. The dot stays when there is no such picture.
  public static func image(named name: String, size: Double = 40) -> OamIcon {
    OamIcon(.named(name), size: size)
  }

  /// The content of a PNG, JPEG or WebP. `size` is its longest side, in points.
  public static func image(_ data: Data, size: Double = 40) -> OamIcon {
    OamIcon(.data(data), size: size)
  }

  public static let motorcycle = OamIcon(ready: "motorcycle")
  public static let bicycle = OamIcon(ready: "bicycle")
  public static let car = OamIcon(ready: "car")
  public static let bus = OamIcon(ready: "bus")
  public static let truck = OamIcon(ready: "truck")
  public static let shop = OamIcon(ready: "shop")
  public static let market = OamIcon(ready: "market")
  public static let restaurant = OamIcon(ready: "restaurant")
  public static let hotel = OamIcon(ready: "hotel")
  public static let home = OamIcon(ready: "home")
  public static let pharmacy = OamIcon(ready: "pharmacy")
  public static let hospital = OamIcon(ready: "hospital")
  public static let school = OamIcon(ready: "school")
  public static let bank = OamIcon(ready: "bank")
  public static let fuel = OamIcon(ready: "fuel")
  public static let garage = OamIcon(ready: "garage")
  public static let package = OamIcon(ready: "package")
  public static let person = OamIcon(ready: "person")
  public static let flag = OamIcon(ready: "flag")
  public static let star = OamIcon(ready: "star")

  /// The ready-made icons.
  public static let all: [OamIcon] = [
    .motorcycle,
    .bicycle,
    .car,
    .bus,
    .truck,
    .shop,
    .market,
    .restaurant,
    .hotel,
    .home,
    .pharmacy,
    .hospital,
    .school,
    .bank,
    .fuel,
    .garage,
    .package,
    .person,
    .flag,
    .star,
  ]
}
