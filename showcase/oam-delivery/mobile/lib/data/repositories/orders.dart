import 'package:oam_delivery/data/models/models.dart';
import 'package:oam_delivery/data/services/api.dart';
import 'package:openafricamaps/openafricamaps.dart' show GeoPoint;

/// Un bout du trajet, tel que l'API le veut : le point, le nom choisi, la consigne.
class Spot {
  const Spot(this.place, {this.note});
  final Place place;
  final String? note;

  Json toJson() => {
    ...place.point.toJson(),
    // Le quartier se retrouve seul ; un nom choisi, non.
    'name': place.label == place.area ? null : place.label,
    'note': note,
  };
  Spot withNote(String? text) => Spot(place, note: (text?.trim().isEmpty ?? true) ? null : text!.trim());
}

abstract final class OrdersRepository {
  static Order _order(Object? json) => Order.fromJson(json! as Json);
  static Quote _quote(Object? json) => Quote.fromJson(json! as Json);

  static Future<Quote> quoteShop(String shopId, Map<String, int> items, Spot dropoff) async => _quote(
    await Api.to.post('/quotes', {
      'kind': 'shop',
      'shopId': shopId,
      'items': [
        for (final MapEntry(:key, :value) in items.entries) {'productId': key, 'quantity': value},
      ],
      'dropoff': dropoff.toJson(),
    }),
  );

  static Future<Quote> quoteParcel({
    required bool goods,
    required Spot pickup,
    required Spot dropoff,
    required SizeClass size,
  }) async => _quote(
    await Api.to.post('/quotes', {
      'kind': goods ? 'goods' : 'parcel',
      'pickup': pickup.toJson(),
      'dropoff': dropoff.toJson(),
      'size': size.name,
    }),
  );

  /// Renvoyer la même demande rend la même commande : un réseau coupé au mauvais
  /// moment ne commande pas deux fois.
  static Future<Order> create(
    String optionId, {
    ({String name, String phone})? recipient,
    String? contents,
    bool senderPays = false,
  }) async => _order(
    await Api.to.post('/orders', {
      'quoteId': optionId,
      'recipient': recipient == null ? null : {'name': recipient.name, 'phone': recipient.phone},
      'contents': contents,
      'payer': senderPays ? 'sender' : 'recipient',
    }),
  );

  static Future<Reading<List<Order>>> active() =>
      Api.to.read('/orders/active', (json) => listOf(json, Order.fromJson));
  static Future<Reading<Order>> read(String id) => Api.to.read('/orders/$id', _order);
  static Future<Reading<Page<OrderRow>>> history({String? cursor}) => Api.to.read(
    '/orders',
    (json) => Page.fromJson(json! as Json, OrderRow.fromJson),
    query: {'cursor': cursor, 'limit': 20},
  );
  static Future<Order> cancel(String id, String? reason) async =>
      _order(await Api.to.post('/orders/$id/cancel', {'reason': reason}));
  static Future<Order> searchAgain(String id) async => _order(await Api.to.post('/orders/$id/search'));

  static Future<Reading<List<Address>>> addresses() =>
      Api.to.read('/addresses', (json) => listOf(json, Address.fromJson));
  static Future<Address> keepAddress(String label, Spot spot) async =>
      Address.fromJson((await Api.to.post('/addresses', {...spot.toJson(), 'label': label}))! as Json);
  static Future<void> forgetAddress(String id) => Api.to.delete('/addresses/$id');
}

abstract final class CourierRepository {
  static Tour _tour(Object? json) => Tour.fromJson(json! as Json);

  static Future<Reading<CourierState>> state() =>
      Api.to.read('/courier', (json) => CourierState.fromJson(json! as Json));
  static Future<CourierState> online(bool online, GeoPoint? at) async => CourierState.fromJson(
    (await Api.to.put('/courier/online', {'online': online, 'position': at?.toJson()}))! as Json,
  );
  static Future<Reading<List<AvailableOrder>>> board() =>
      Api.to.read('/courier/available', (json) => listOf(json, AvailableOrder.fromJson));
  static Future<Reading<Tour>> tour() => Api.to.read('/courier/tour', _tour);
  static Future<Tour> recompute() async => _tour(await Api.to.post('/courier/tour'));
  static Future<Tour> step(String orderId, String action, Json? body) async =>
      _tour(await Api.to.post('/courier/orders/$orderId/$action', body));
  static Future<void> decline(String orderId) => Api.to.post('/courier/orders/$orderId/decline');
  static Future<void> positions(Json batch) => Api.to.post('/courier/positions', batch);

  /// La réponse de `navigation()` d'OpenAfricaMaps, relayée par l'API.
  static Future<Json> navigation(String stopId, GeoPoint from) async =>
      (await Api.to.post('/courier/navigation', {'stopId': stopId, 'from': from.toJson()}))! as Json;

  static Future<Reading<Earnings>> earnings() =>
      Api.to.read('/courier/earnings', (json) => Earnings.fromJson(json! as Json));
  static Future<Reading<Page<OrderRow>>> history({String? cursor}) => Api.to.read(
    '/courier/orders',
    (json) => Page.fromJson(json! as Json, OrderRow.fromJson),
    query: {'cursor': cursor, 'limit': 20},
  );
}
