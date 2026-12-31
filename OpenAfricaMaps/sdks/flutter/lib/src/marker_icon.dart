import 'package:flutter/foundation.dart';
import 'package:flutter/painting.dart';

/// What a marker shows: a ready-made icon inside its dot, or your own picture in
/// place of the dot.
///
/// ```dart
/// OamMarker(id: 'a', point: place.location, icon: OamIcon.shop)
/// OamMarker(id: 'b', point: place.location, icon: const OamIcon.image(AssetImage('assets/logo.png')))
/// ```
@immutable
class OamIcon {
  const OamIcon._(this.name) : image = null, size = 0;

  /// The dot shows until the picture is there, and if it does not load. [size]
  /// is its longest side.
  const OamIcon.image(ImageProvider this.image, {this.size = 40}) : name = null;

  static const motorcycle = OamIcon._('motorcycle');
  static const bicycle = OamIcon._('bicycle');
  static const car = OamIcon._('car');
  static const bus = OamIcon._('bus');
  static const truck = OamIcon._('truck');
  static const shop = OamIcon._('shop');
  static const market = OamIcon._('market');
  static const restaurant = OamIcon._('restaurant');
  static const hotel = OamIcon._('hotel');
  static const home = OamIcon._('home');
  static const pharmacy = OamIcon._('pharmacy');
  static const hospital = OamIcon._('hospital');
  static const school = OamIcon._('school');
  static const bank = OamIcon._('bank');
  static const fuel = OamIcon._('fuel');
  static const garage = OamIcon._('garage');
  static const package = OamIcon._('package');
  static const person = OamIcon._('person');
  static const flag = OamIcon._('flag');
  static const star = OamIcon._('star');

  /// The ready-made icons.
  static const values = [
    motorcycle,
    bicycle,
    car,
    bus,
    truck,
    shop,
    market,
    restaurant,
    hotel,
    home,
    pharmacy,
    hospital,
    school,
    bank,
    fuel,
    garage,
    package,
    person,
    flag,
    star,
  ];

  /// Name of a ready-made icon.
  final String? name;
  final ImageProvider? image;
  final double size;

  @override
  bool operator ==(Object other) =>
      other is OamIcon &&
      other.name == name &&
      other.image == image &&
      other.size == size;

  @override
  int get hashCode => Object.hash(name, image, size);
}
