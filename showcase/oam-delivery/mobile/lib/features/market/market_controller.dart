import 'dart:async';
import 'dart:convert';

import 'package:get/get.dart';
import 'package:get_storage/get_storage.dart';
import 'package:oam_delivery/common/load.dart';
import 'package:oam_delivery/data/models/models.dart';
import 'package:oam_delivery/data/repositories/market.dart';
import 'package:oam_delivery/data/repositories/orders.dart';
import 'package:oam_delivery/features/places/place_picker.dart' show bamako;

/// Où livrer, quoi chercher : ce que le marché montre.
class MarketController extends GetxController {
  static MarketController get to => Get.find();
  final GetStorage _box = GetStorage();

  /// L'adresse de livraison, gardée d'une fois à l'autre.
  final spot = Rxn<Spot>();
  final kind = Rxn<ShopKind>();
  final text = ''.obs;
  final onlyOpen = false.obs;
  final asMap = false.obs;

  late final shops = Load<List<ShopCard>>(
    () => MarketRepository.shops(near: spot.value?.place.point, kind: kind.value, text: text.value.trim()),
  );

  List<ShopCard> get shown => [
    for (final shop in shops.value.value ?? const <ShopCard>[])
      if (!onlyOpen.value || shop.open) shop,
  ];

  @override
  void onInit() {
    super.onInit();
    final kept = _box.read<String>('spot');
    if (kept != null) {
      final json = jsonDecode(kept) as Json;
      spot.value = Spot(Place.fromJson(json['place'] as Json), note: json['note'] as String?);
    }
    everAll([spot, kind], (_) => shops());
    debounce(text, (_) => shops(), time: const Duration(milliseconds: 350));
    shops();
  }

  void deliverTo(Spot next) {
    spot.value = next;
    unawaited(_box.write('spot', jsonEncode({'place': next.place.toJson(), 'note': next.note})));
  }

  /// Le centre de la carte tant que personne n'a dit où livrer.
  static const start = bamako;
}
