import 'package:oam_delivery/data/models/models.dart';
import 'package:oam_delivery/data/services/api.dart';
import 'package:openafricamaps/openafricamaps.dart' show GeoPoint;

abstract final class MarketRepository {
  static Map<String, Object?> _near(GeoPoint? near) => {
    'latitude': near?.latitude,
    'longitude': near?.longitude,
  };

  static Future<Reading<List<ShopCard>>> shops({GeoPoint? near, ShopKind? kind, String? text}) => Api.to.read(
    '/shops',
    (json) => listOf(json, ShopCard.fromJson),
    query: {..._near(near), 'kind': kind?.name, 'q': (text?.isEmpty ?? true) ? null : text},
  );

  static Future<Reading<Shop>> shop(String id, {GeoPoint? near}) =>
      Api.to.read('/shops/$id', (json) => Shop.fromJson(json! as Json), query: _near(near));
}
