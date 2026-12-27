import 'package:get/get.dart';
import 'package:oam_delivery/data/models/models.dart';

/// Le panier, chez un seul commerce : un livreur, un départ, un prix.
class Cart extends GetxService {
  static Cart get to => Get.find();

  final shop = Rxn<ShopCard>();
  final items = <String, int>{}.obs;
  final _known = <String, Product>{};

  int of(String productId) => items[productId] ?? 0;
  int get count => items.values.fold(0, (sum, quantity) => sum + quantity);

  /// Pour l'écran seulement : le serveur refait le compte avec ses prix.
  int get total => items.entries.fold(0, (sum, line) => sum + _known[line.key]!.price * line.value);
  List<Product> get products => [for (final id in items.keys) _known[id]!];

  bool holdsAnother(ShopCard next) => count > 0 && shop.value?.id != next.id;

  void put(ShopCard from, Product product, int quantity) {
    if (shop.value?.id != from.id) {
      items.clear();
      _known.clear();
      shop.value = from;
    }
    _known[product.id] = product;
    quantity <= 0 ? items.remove(product.id) : items[product.id] = quantity;
  }

  void clear() {
    items.clear();
    _known.clear();
    shop.value = null;
  }
}
