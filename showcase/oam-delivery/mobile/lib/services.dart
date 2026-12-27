import 'dart:async';

import 'package:get/get.dart';
import 'package:http/http.dart' as http;
import 'package:oam_delivery/data/models/models.dart';
import 'package:oam_delivery/data/repositories/places.dart';
import 'package:oam_delivery/data/services/api.dart';
import 'package:oam_delivery/data/services/gps.dart';
import 'package:oam_delivery/data/services/live.dart';
import 'package:oam_delivery/data/services/outbox.dart';
import 'package:oam_delivery/data/services/session.dart';
import 'package:oam_delivery/data/services/tracker.dart';
import 'package:oam_delivery/data/services/voice.dart';
import 'package:oam_delivery/features/account/settings.dart';
import 'package:oam_delivery/features/courier/courier_controller.dart';
import 'package:oam_delivery/features/market/cart.dart';
import 'package:oam_delivery/features/market/market_controller.dart';
import 'package:oam_delivery/features/orders/orders_controller.dart';
import 'package:oam_delivery/features/parcel/parcel_screen.dart';
import 'package:oam_delivery/features/places/address_sheet.dart';
import 'package:oam_delivery/utils/config.dart';
import 'package:openafricamaps/openafricamaps.dart' show OamClient;

/// Tout ce qui vit aussi longtemps que l'application, dans l'ordre où l'un a
/// besoin de l'autre. Les tests passent leurs propres liaisons.
Future<void> startServices({
  http.Client? client,
  SessionStore? store,
  OamClient? oam,
  Live? live,
  Gps? gps,
  Voice? voice,
}) async {
  Get
    ..put(Settings())
    ..put(gps ?? Gps())
    ..put(voice ?? Voice())
    ..put(PlacesRepository(oam ?? OamClient(baseUrl: Config.mapsUrl, apiKey: Config.mapsKey)));
  await Get.put(Api(client ?? http.Client(), store ?? SecureSessionStore())).restore();
  Get
    ..put(live ?? Live())
    ..put(Outbox())
    ..put(Tracker())
    ..put(Cart())
    ..put(AddressBook())
    ..put(MarketController(), permanent: true)
    ..put(ParcelController(), permanent: true)
    ..put(OrdersController(), permanent: true)
    ..put(CourierController(), permanent: true);

  // Le direct suit le compte : ouvert dès qu'on entre, fermé dès qu'on sort.
  String? opened;
  void follow(Me? me) {
    if (me?.id == opened) return;
    opened = me?.id;
    Live.to.close();
    if (me != null) unawaited(Live.to.open());
  }

  follow(Api.to.me.value);
  ever(Api.to.me, follow);
}
