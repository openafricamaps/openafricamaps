// La version Dart de contract/index.d.ts. Les objets se lisent depuis le JSON de
// l'API ; le cache garde ce JSON, donc rien ici ne se réécrit.
import 'package:openafricamaps/openafricamaps.dart' show GeoPoint;

typedef Json = Map<String, dynamic>;

List<T> listOf<T>(Object? json, T Function(Json) read) => [
  for (final item in (json as List<dynamic>? ?? const [])) read(item as Json),
];
DateTime? _date(Object? value) => value == null ? null : DateTime.parse(value as String);
GeoPoint _point(Json json) =>
    GeoPoint((json['latitude'] as num).toDouble(), (json['longitude'] as num).toDouble());

/// GeoJSON écrit longitude d'abord.
List<GeoPoint> lineOf(Object? json) => [
  for (final pair in ((json as Json?)?['coordinates'] as List<dynamic>? ?? const []))
    GeoPoint(((pair as List<dynamic>)[1] as num).toDouble(), (pair[0] as num).toDouble()),
];

T _enum<T extends Enum>(List<T> values, Object? name, T other) =>
    values.firstWhere((value) => value.name == name, orElse: () => other);

enum Role { client, courier, merchant, admin }

enum Review { pending, approved, refused }

enum VehicleKind {
  moto('Moto'),
  tricycle('Tricycle'),
  car('Voiture'),
  truck('Camion');

  const VehicleKind(this.label);
  final String label;
}

enum OrderKind { shop, parcel, goods }

enum SizeClass {
  small('Petit', 'Tient dans un sac, 5 kg au plus'),
  medium('Moyen', 'Un carton, 20 kg au plus'),
  large('Gros', 'Un sac de riz ou deux, 100 kg au plus'),
  bulky('Encombrant', 'Un frigo, un lit, 500 kg au plus'),
  freight('Chargement', 'Ciment, déménagement, 1,5 tonne au plus');

  const SizeClass(this.label, this.hint);
  final String label;
  final String hint;
}

enum OrderStatus {
  placed,
  preparing,
  ready,
  onTheWay('on_the_way'),
  delivered,
  refused,
  cancelled,
  returned;

  const OrderStatus([this.wire]);
  final String? wire;

  static OrderStatus read(Object? value) =>
      values.firstWhere((one) => (one.wire ?? one.name) == value, orElse: () => placed);
  bool get isOver => index >= delivered.index;
}

enum CourierSearch { idle, searching, found, none }

enum ShopKind {
  restaurant('Restaurants', 'Restaurant', 'rice'),
  bakery('Boulangeries', 'Boulangerie', 'bread'),
  grocery('Épiceries', 'Épicerie', 'sack'),
  market('Marché', 'Étal de marché', 'tomato'),
  hardware('Quincailleries', 'Quincaillerie', 'tools');

  const ShopKind(this.plural, this.label, this.motif);
  final String plural, label, motif;
}

class Place {
  const Place({required this.point, required this.label, required this.area, this.landmark, this.plusCode});
  Place.fromJson(Json json)
    : point = _point(json),
      label = json['label'] as String,
      area = json['area'] as String,
      landmark = json['landmark'] as String?,
      plusCode = json['plusCode'] as String?;

  final GeoPoint point;
  final String label, area;
  final String? landmark, plusCode;

  Json toJson() => {
    ...point.toJson(),
    'label': label,
    'area': area,
    'landmark': landmark,
    'plusCode': plusCode,
  };

  /// Ce qui aide le plus à trouver : le quartier s'il n'est pas déjà dit, puis le repère.
  String get detail => label == area ? landmark ?? '' : around;

  /// Le quartier et son repère : « Bozola, à 50 m au sud de la gare ».
  String get around => [area, ?_near].join(', ');

  /// Au milieu d'une phrase, « À côté de » perd sa majuscule.
  String? get _near => landmark?.replaceFirst(RegExp('^À '), 'à ');
}

class Me {
  Me.fromJson(Json json)
    : id = json['id'] as String,
      role = _enum(Role.values, json['role'], Role.client),
      name = json['name'] as String,
      phone = json['phone'] as String,
      demo = json['demo'] as bool? ?? false;

  final String id, name, phone;
  final Role role;
  final bool demo;
  Json toJson() => {'id': id, 'role': role.name, 'name': name, 'phone': phone, 'demo': demo};
  String get firstName => name.split(' ').first;
}

class ShopCard {
  ShopCard.fromJson(Json json)
    : id = json['id'] as String,
      name = json['name'] as String,
      kind = _enum(ShopKind.values, json['kind'], ShopKind.market),
      motif = json['motif'] as String,
      description = json['description'] as String?,
      place = Place.fromJson(json['place'] as Json),
      open = json['open'] as bool,
      paused = json['paused'] as bool,
      closesAt = json['closesAt'] as String?,
      opensAt = json['opensAt'] as String?,
      prepMinutes = json['prepMinutes'] as int,
      distanceMeters = (json['distanceMeters'] as num?)?.toDouble(),
      delivers = json['delivers'] as bool?,
      demo = json['demo'] as bool? ?? false;

  final String id, name, motif;
  final ShopKind kind;
  final String? description, closesAt, opensAt;
  final Place place;
  final bool open, paused, demo;
  final int prepMinutes;
  final double? distanceMeters;
  final bool? delivers;

  String get openText => open
      ? (closesAt == null ? 'Ouvert' : 'Ouvert jusqu’à $closesAt')
      : paused
      ? 'En pause'
      : opensAt == null
      ? 'Fermé'
      : 'Ouvre $opensAt';
}

class Product {
  Product.fromJson(Json json)
    : id = json['id'] as String,
      name = json['name'] as String,
      description = json['description'] as String?,
      price = json['price'] as int,
      section = json['section'] as String,
      available = json['available'] as bool,
      motif = json['motif'] as String,
      photo = json['photo'] as String?;

  final String id, name, section, motif;
  final String? description, photo;
  final int price;
  final bool available;
}

class Shop extends ShopCard {
  Shop.fromJson(super.json) : products = listOf(json['products'], Product.fromJson), super.fromJson();
  final List<Product> products;
}

class Address {
  Address.fromJson(Json json)
    : id = json['id'] as String,
      label = json['label'] as String,
      place = Place.fromJson(json['place'] as Json),
      note = json['note'] as String?;
  final String id, label;
  final Place place;
  final String? note;
}

class OrderItem {
  OrderItem.fromJson(Json json)
    : name = json['name'] as String,
      unitPrice = json['unitPrice'] as int,
      quantity = json['quantity'] as int;
  final String name;
  final int unitPrice, quantity;
}

class QuoteOption {
  QuoteOption.fromJson(Json json)
    : id = json['id'] as String,
      vehicle = _enum(VehicleKind.values, json['vehicle'], VehicleKind.moto),
      distanceMeters = (json['distanceMeters'] as num).toDouble(),
      durationSeconds = (json['durationSeconds'] as num).toDouble(),
      route = lineOf(json['route']),
      fee = json['fee'] as int,
      feeLines = [
        for (final line in json['feeLines'] as List<dynamic>)
          (label: (line as Json)['label'] as String, amount: line['amount'] as int),
      ],
      total = json['total'] as int,
      carRoute = json['carRoute'] as bool;

  final String id;
  final VehicleKind vehicle;
  final double distanceMeters, durationSeconds;
  final List<GeoPoint> route;
  final int fee, total;
  final List<({String label, int amount})> feeLines;
  final bool carRoute;
}

class Quote {
  Quote.fromJson(Json json)
    : pickup = Place.fromJson(json['pickup'] as Json),
      dropoff = Place.fromJson(json['dropoff'] as Json),
      itemsTotal = json['itemsTotal'] as int,
      weightGrams = json['weightGrams'] as int,
      options = listOf(json['options'], QuoteOption.fromJson),
      expiresAt = DateTime.parse(json['expiresAt'] as String);
  final Place pickup, dropoff;
  final int itemsTotal, weightGrams;
  final List<QuoteOption> options;
  final DateTime expiresAt;
}

class Position {
  Position.fromJson(Json json)
    : point = _point(json),
      heading = (json['heading'] as num?)?.toDouble(),
      at = DateTime.parse(json['at'] as String);
  final GeoPoint point;
  final double? heading;
  final DateTime at;
}

class CourierCard {
  CourierCard.fromJson(Json json)
    : name = json['name'] as String,
      phone = json['phone'] as String?,
      vehicle = _enum(VehicleKind.values, json['vehicle'], VehicleKind.moto),
      model = json['model'] as String,
      plate = json['plate'] as String,
      deliveries = json['deliveries'] as int,
      simulated = json['simulated'] as bool? ?? false;
  final String name, model, plate;
  final String? phone;
  final VehicleKind vehicle;
  final int deliveries;
  final bool simulated;
}

typedef Eta = ({DateTime arriveAt, int stopsBefore});
Eta? etaOf(Object? json) => json == null
    ? null
    : (
        arriveAt: DateTime.parse((json as Json)['arriveAt'] as String),
        stopsBefore: json['stopsBefore'] as int,
      );

class Order {
  Order.fromJson(Json json)
    : id = json['id'] as String,
      code = json['code'] as String,
      kind = _enum(OrderKind.values, json['kind'], OrderKind.shop),
      status = OrderStatus.read(json['status']),
      search = _enum(CourierSearch.values, json['search'], CourierSearch.idle),
      shopName = (json['shop'] as Json?)?['name'] as String?,
      shopPhone = (json['shop'] as Json?)?['phone'] as String?,
      motif = (json['shop'] as Json?)?['motif'] as String? ?? 'parcel',
      recipientName = (json['recipient'] as Json?)?['name'] as String?,
      recipientPhone = (json['recipient'] as Json?)?['phone'] as String?,
      pickup = Place.fromJson(json['pickup'] as Json),
      dropoff = Place.fromJson(json['dropoff'] as Json),
      dropoffNote = json['dropoffNote'] as String?,
      contents = json['contents'] as String?,
      vehicle = _enum(VehicleKind.values, json['vehicle'], VehicleKind.moto),
      items = listOf(json['items'], OrderItem.fromJson),
      itemsTotal = json['itemsTotal'] as int,
      fee = json['fee'] as int,
      total = json['total'] as int,
      payerIsSender = json['payer'] == 'sender',
      distanceMeters = (json['distanceMeters'] as num).toDouble(),
      route = lineOf(json['route']),
      courier = json['courier'] == null ? null : CourierCard.fromJson(json['courier'] as Json),
      courierPosition = json['courierPosition'] == null
          ? null
          : Position.fromJson(json['courierPosition'] as Json),
      courierArrived = json['courierArrived'] as bool? ?? false,
      eta = etaOf(json['eta']),
      handoverCode = json['handoverCode'] as String?,
      prepMinutes = json['prepMinutes'] as int?,
      readyAt = _date(json['readyAt']),
      reason = json['reason'] as String?,
      events = [
        for (final event in json['events'] as List<dynamic>? ?? const [])
          (type: (event as Json)['type'] as String, at: DateTime.parse(event['at'] as String)),
      ],
      createdAt = DateTime.parse(json['createdAt'] as String),
      endedAt = _date(json['endedAt']),
      demo = json['demo'] as bool? ?? false;

  final String id, code, motif;
  final OrderKind kind;
  final OrderStatus status;
  final CourierSearch search;
  final String? shopName,
      shopPhone,
      recipientName,
      recipientPhone,
      dropoffNote,
      contents,
      handoverCode,
      reason;
  final Place pickup, dropoff;
  final VehicleKind vehicle;
  final List<OrderItem> items;
  final int itemsTotal, fee, total;
  final bool payerIsSender, courierArrived, demo;
  final double distanceMeters;
  final List<GeoPoint> route;
  final CourierCard? courier;
  final Position? courierPosition;
  final Eta? eta;
  final int? prepMinutes;
  final DateTime? readyAt, endedAt;
  final DateTime createdAt;
  final List<({String type, DateTime at})> events;

  String get title => shopName ?? (kind == OrderKind.goods ? 'Marchandise' : 'Colis');
  DateTime? timeOf(String event) => events.where((one) => one.type == event).lastOrNull?.at;
}

class OrderRow {
  OrderRow.fromJson(Json json)
    : id = json['id'] as String,
      code = json['code'] as String,
      kind = _enum(OrderKind.values, json['kind'], OrderKind.shop),
      status = OrderStatus.read(json['status']),
      title = json['title'] as String,
      motif = json['motif'] as String,
      dropoffLabel = json['dropoffLabel'] as String,
      fee = json['fee'] as int,
      total = json['total'] as int,
      createdAt = DateTime.parse(json['createdAt'] as String),
      demo = json['demo'] as bool? ?? false;
  final String id, code, title, motif, dropoffLabel;
  final OrderKind kind;
  final OrderStatus status;
  final int fee, total;
  final DateTime createdAt;
  final bool demo;
}

class Page<T> {
  Page.fromJson(Json json, T Function(Json) read)
    : rows = listOf(json['rows'], read),
      next = json['next'] as String?,
      total = json['total'] as int;
  final List<T> rows;
  final String? next;
  final int total;
}

class AvailableOrder {
  AvailableOrder.fromJson(Json json)
    : orderId = json['orderId'] as String,
      code = json['code'] as String,
      kind = _enum(OrderKind.values, json['kind'], OrderKind.shop),
      title = json['title'] as String,
      motif = json['motif'] as String,
      pickup = Place.fromJson(json['pickup'] as Json),
      dropoffArea = json['dropoffArea'] as String,
      size = _enum(SizeClass.values, json['size'], SizeClass.small),
      weightGrams = json['weightGrams'] as int,
      distanceMeters = (json['distanceMeters'] as num).toDouble(),
      fee = json['fee'] as int,
      approachMeters = (json['approachMeters'] as num?)?.toDouble(),
      approachSeconds = (json['approachSeconds'] as num?)?.toDouble(),
      readyAt = _date(json['readyAt']),
      offeredUntil = _date(json['offeredUntil']),
      demo = json['demo'] as bool? ?? false;
  final String orderId, code, title, motif, dropoffArea;
  final OrderKind kind;
  final Place pickup;
  final SizeClass size;
  final int weightGrams, fee;
  final double distanceMeters;
  final double? approachMeters, approachSeconds;
  final DateTime? readyAt, offeredUntil;
  final bool demo;
}

class StopOrder {
  StopOrder.fromJson(Json json)
    : id = json['id'] as String,
      code = json['code'] as String,
      title = json['title'] as String,
      contents = json['contents'] as String,
      ready = json['ready'] as bool,
      readyAt = _date(json['readyAt']);
  final String id, code, title, contents;
  final bool ready;
  final DateTime? readyAt;
}

class TourStop {
  TourStop.fromJson(Json json)
    : id = json['id'] as String,
      isPickup = json['kind'] == 'pickup',
      place = Place.fromJson(json['place'] as Json),
      note = json['note'] as String?,
      contactName = (json['contact'] as Json)['name'] as String,
      contactPhone = (json['contact'] as Json)['phone'] as String,
      orders = listOf(json['orders'], StopOrder.fromJson),
      collect = json['collect'] as int,
      legMeters = (json['legMeters'] as num?)?.toDouble(),
      legSeconds = (json['legSeconds'] as num?)?.toDouble(),
      arriveAt = _date(json['arriveAt']),
      arrived = json['arrived'] as bool;

  TourStop._(TourStop from, {required this.orders, required this.arrived})
    : id = from.id,
      isPickup = from.isPickup,
      place = from.place,
      note = from.note,
      contactName = from.contactName,
      contactPhone = from.contactPhone,
      collect = from.collect,
      legMeters = from.legMeters,
      legSeconds = from.legSeconds,
      arriveAt = from.arriveAt;

  final String id, contactName, contactPhone;
  final bool isPickup, arrived;
  final Place place;
  final String? note;
  final List<StopOrder> orders;
  final int collect;
  final double? legMeters, legSeconds;
  final DateTime? arriveAt;

  TourStop copyWith({List<StopOrder>? orders, bool? arrived}) =>
      TourStop._(this, orders: orders ?? this.orders, arrived: arrived ?? this.arrived);
}

class Tour {
  Tour.fromJson(Json json)
    : stops = listOf(json['stops'], TourStop.fromJson),
      route = lineOf(json['route']),
      distanceMeters = (json['distanceMeters'] as num?)?.toDouble(),
      durationSeconds = (json['durationSeconds'] as num?)?.toDouble(),
      method = json['method'] as String,
      carRoute = json['carRoute'] as bool,
      computedAt = DateTime.parse(json['computedAt'] as String);

  Tour._(Tour from, this.stops)
    : route = from.route,
      distanceMeters = from.distanceMeters,
      durationSeconds = from.durationSeconds,
      method = from.method,
      carRoute = from.carRoute,
      computedAt = from.computedAt;

  final List<TourStop> stops;
  final List<GeoPoint> route;
  final double? distanceMeters, durationSeconds;
  final String method;
  final bool carRoute;
  final DateTime computedAt;

  /// Le service de cartes ne répondait pas : ordre à vol d'oiseau, aucune durée.
  bool get straight => method == 'distance';
  Tour withStops(List<TourStop> next) => Tour._(this, next);
}

class CourierState {
  CourierState.fromJson(Json json)
    : review = _enum(Review.values, json['review'], Review.pending),
      reviewNote = json['reviewNote'] as String?,
      vehicle = _enum(VehicleKind.values, (json['vehicle'] as Json)['kind'], VehicleKind.moto),
      model = (json['vehicle'] as Json)['model'] as String,
      plate = (json['vehicle'] as Json)['plate'] as String,
      online = json['online'] as bool,
      maxOrders = json['maxOrders'] as int,
      carriedOrders = json['carriedOrders'] as int;
  final Review review;
  final String? reviewNote;
  final VehicleKind vehicle;
  final String model, plate;
  final bool online;
  final int maxOrders, carriedOrders;
}

typedef Take = ({int amount, int count});
Take _take(Object? value) {
  final json = value! as Json;
  return (amount: json['amount'] as int, count: json['count'] as int);
}

class Earnings {
  Earnings.fromJson(Json json)
    : today = _take(json['today']),
      week = _take(json['week']),
      days = [
        for (final day in json['days'] as List<dynamic>)
          (
            day: DateTime.parse((day as Json)['day'] as String),
            amount: day['amount'] as int,
            count: day['count'] as int,
          ),
      ],
      owed = [
        for (final shop in json['owed'] as List<dynamic>)
          (
            name: (shop as Json)['shopName'] as String,
            amount: shop['amount'] as int,
            count: shop['count'] as int,
          ),
      ];
  final Take today, week;
  final List<({DateTime day, int amount, int count})> days;
  final List<({String name, int amount, int count})> owed;
}
