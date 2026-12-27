import 'package:oam_delivery/data/models/models.dart';

const Json somewhere = {
  'latitude': 12.62,
  'longitude': -8.01,
  'label': 'Badalabougou',
  'area': 'Badalabougou',
  'landmark': 'À 40 m au nord de Pharmacie du Fleuve',
  'plusCode': 'J2F3+69',
};
const Json home = {
  'latitude': 12.635,
  'longitude': -8.0,
  'label': 'Chez Awa',
  'area': 'Hamdallaye',
  'landmark': null,
  'plusCode': null,
};

Json shop({String id = 's1', String name = 'La Cuvette', bool open = true, bool? delivers = true}) => {
  'id': id,
  'name': name,
  'kind': 'restaurant',
  'motif': 'rice',
  'description': 'Riz et sauces du jour',
  'place': somewhere,
  'open': open,
  'paused': false,
  'closesAt': open ? '22:00' : null,
  'opensAt': open ? null : 'demain à 08:00',
  'prepMinutes': 20,
  'distanceMeters': 1200,
  'delivers': delivers,
  'demo': true,
};

Json product(String id, String name, int price, {String section = 'Plats', bool available = true}) => {
  'id': id,
  'name': name,
  'description': 'Fait ce matin',
  'price': price,
  'section': section,
  'available': available,
  'motif': 'rice',
  'photo': null,
};

Json quote({int items = 3000, int fee = 700, String id = 'q1'}) => {
  'kind': 'shop',
  'shop': null,
  'pickup': somewhere,
  'dropoff': home,
  'items': <Object?>[],
  'itemsTotal': items,
  'weightGrams': 800,
  'options': [
    {
      'id': id,
      'vehicle': 'moto',
      'distanceMeters': 2400,
      'durationSeconds': 480,
      'route': {
        'type': 'LineString',
        'coordinates': [
          [-8.01, 12.62],
          [-8.0, 12.635],
        ],
      },
      'fee': fee,
      'feeLines': [
        {'label': 'Prise en charge', 'amount': 500},
        {'label': 'Distance', 'amount': fee - 500},
      ],
      'total': items + fee,
      'carRoute': false,
    },
  ],
  'expiresAt': DateTime.now().add(const Duration(minutes: 15)).toIso8601String(),
};

Json order({
  String id = 'o1',
  String code = 'K4 27',
  String status = 'placed',
  String search = 'idle',
  Json? courier,
  List<String> events = const [],
}) => {
  'id': id,
  'code': code,
  'kind': 'shop',
  'status': status,
  'search': search,
  'shop': {'id': 's1', 'name': 'La Cuvette', 'phone': '+22370000000', 'motif': 'rice'},
  'client': {'id': 'c1', 'name': 'Awa Traoré', 'phone': null},
  'recipient': null,
  'pickup': somewhere,
  'dropoff': home,
  'dropoffNote': 'Portail bleu',
  'contents': null,
  'vehicle': 'moto',
  'items': [
    {'productId': 'p1', 'name': 'Riz au gras', 'unitPrice': 1500, 'quantity': 2},
  ],
  'itemsTotal': 3000,
  'fee': 700,
  'total': 3700,
  'payer': 'recipient',
  'distanceMeters': 2400,
  'route': null,
  'courier': courier,
  'courierPosition': null,
  'courierArrived': false,
  'eta': null,
  'handoverCode': '4271',
  'prepMinutes': null,
  'readyAt': null,
  'reason': null,
  'events': [
    for (final type in events) {'type': type, 'at': DateTime.now().toIso8601String()},
  ],
  'createdAt': DateTime.now().toIso8601String(),
  'endedAt': status == 'delivered' ? DateTime.now().toIso8601String() : null,
  'demo': true,
};

Json stopOrder(String id, String code, {bool ready = true}) => {
  'id': id,
  'code': code,
  'title': 'La Cuvette',
  'contents': '2 × Riz au gras',
  'ready': ready,
  'readyAt': null,
};

Json stop(String id, List<Json> orders, {bool arrived = false, int collect = 0}) => {
  'id': id,
  'kind': id.split(':').first,
  'place': id.startsWith('pickup') ? somewhere : home,
  'note': id.startsWith('pickup') ? null : 'Portail bleu',
  'contact': {'name': 'Awa Traoré', 'phone': '+22320000002'},
  'orders': orders,
  'collect': collect,
  'legMeters': 900,
  'legSeconds': 200,
  'arriveAt': DateTime.now().add(const Duration(minutes: 6)).toIso8601String(),
  'arrived': arrived,
};

Json tour(List<Json> stops, {String method = 'optimize'}) => {
  'stops': stops,
  'route': {
    'type': 'LineString',
    'coordinates': [
      [-8.01, 12.62],
      [-8.0, 12.635],
    ],
  },
  'distanceMeters': method == 'distance' ? null : 2400,
  'durationSeconds': method == 'distance' ? null : 480,
  'method': method,
  'carRoute': false,
  'computedAt': DateTime.now().toIso8601String(),
};

/// Un repas à prendre au commerce, puis à remettre.
Json simpleTour({bool atPickup = false}) => tour([
  stop('pickup:o1', [stopOrder('o1', 'K4 27')], arrived: atPickup),
  stop('dropoff:o1', [stopOrder('o1', 'K4 27')], collect: 3700),
]);

Json courierState({String review = 'approved', bool online = true}) => {
  'review': review,
  'reviewNote': null,
  'vehicle': {'kind': 'moto', 'model': 'Boxer rouge', 'plate': 'DÉMO 001'},
  'online': online,
  'maxOrders': 5,
  'maxWeightGrams': 25000,
  'carriedOrders': 1,
  'carriedWeightGrams': 800,
};

Json available({String id = 'o9', String code = 'B7 12', int seconds = 30}) => {
  'orderId': id,
  'code': code,
  'kind': 'parcel',
  'title': 'Colis',
  'motif': 'parcel',
  'pickup': somewhere,
  'dropoffArea': 'Hamdallaye',
  'size': 'small',
  'weightGrams': 5000,
  'distanceMeters': 3200,
  'fee': 900,
  'approachMeters': 450,
  'approachSeconds': 90,
  'readyAt': null,
  'offeredUntil': DateTime.now().add(Duration(seconds: seconds)).toIso8601String(),
  'demo': true,
};

Json earnings() => {
  'today': {'amount': 4200, 'count': 5},
  'week': {'amount': 21400, 'count': 26},
  'days': [
    for (var i = 13; i >= 0; i--)
      {
        'day': DateTime.now().subtract(Duration(days: i)).toIso8601String().substring(0, 10),
        'amount': i == 0 ? 4200 : 900 * (i % 5),
        'count': i % 5,
      },
  ],
  'owed': [
    {'shopId': 's1', 'shopName': 'La Cuvette', 'amount': 3000, 'count': 1},
  ],
};
