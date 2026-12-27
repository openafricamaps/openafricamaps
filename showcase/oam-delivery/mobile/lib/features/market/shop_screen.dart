import 'package:flutter/material.dart';
import 'package:get/get.dart';
import 'package:iconsax_plus/iconsax_plus.dart';
import 'package:oam_delivery/common/go.dart';
import 'package:oam_delivery/common/load.dart';
import 'package:oam_delivery/common/widgets/app_page.dart';
import 'package:oam_delivery/common/widgets/basin.dart';
import 'package:oam_delivery/common/widgets/enamel.dart';
import 'package:oam_delivery/common/widgets/fields.dart';
import 'package:oam_delivery/common/widgets/states.dart';
import 'package:oam_delivery/common/widgets/tags.dart';
import 'package:oam_delivery/data/models/models.dart';
import 'package:oam_delivery/data/repositories/market.dart';
import 'package:oam_delivery/features/checkout/checkout_screen.dart';
import 'package:oam_delivery/features/market/cart.dart';
import 'package:oam_delivery/features/market/market_controller.dart';
import 'package:oam_delivery/features/places/address_sheet.dart';
import 'package:oam_delivery/utils/device/haptics.dart';
import 'package:oam_delivery/utils/format.dart';
import 'package:oam_delivery/utils/theme/design_tokens.dart';

/// L'étal d'un commerce : ses produits par famille, et le panier sous le pouce.
class ShopScreen extends StatefulWidget {
  const ShopScreen({super.key, required this.shop});
  final ShopCard shop;
  @override
  State<ShopScreen> createState() => _ShopScreenState();
}

class _ShopScreenState extends State<ShopScreen> {
  late final _shop = Load<Shop>(
    () => MarketRepository.shop(widget.shop.id, near: MarketController.to.spot.value?.place.point),
  );
  late final Worker _moved;

  @override
  void initState() {
    super.initState();
    _shop();
    _moved = ever(MarketController.to.spot, (_) => _shop());
  }

  @override
  void dispose() {
    _moved.dispose();
    super.dispose();
  }

  Future<void> _put(Shop shop, Product product, int quantity) async {
    final cart = Cart.to;
    if (cart.holdsAnother(shop)) {
      final sure = await openSheet<bool>(
        context,
        title: 'Changer de commerce\u00a0?',
        builder: (context) => Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              'Votre panier vient de ${cart.shop.value!.name}. Un livreur part d’un seul commerce : '
              'ce panier sera vidé.',
              style: context.text.bodyLarge,
            ),
            const SizedBox(height: 18),
            EnamelButton(
              id: 'cart-replace',
              label: 'Commencer un autre panier',
              onPressed: () => Navigator.pop(context, true),
            ),
            TextButton(onPressed: () => Navigator.pop(context), child: const Text('Garder mon panier')),
          ],
        ),
      );
      if (sure != true) return;
    }
    await Haptics.light();
    cart.put(shop, product, quantity);
  }

  @override
  Widget build(BuildContext context) => Obx(() {
    final shop = _shop.value.value;
    final known = shop ?? widget.shop;
    final ink = context.colors.onPlate;
    return AppPage(
      staleSince: _shop.staleSince.value,
      header: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Transform.translate(offset: const Offset(-8, -4), child: const AppBackButton()),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const SizedBox(height: 4),
                Semantics(
                  header: true,
                  child: Text(known.name, style: context.sign(23, color: ink)),
                ),
                const SizedBox(height: 6),
                Text(
                  known.place.around,
                  style: context.text.bodyMedium?.copyWith(color: ink.withValues(alpha: 0.86)),
                ),
                const SizedBox(height: 4),
                Text(
                  known.open
                      ? '${known.openText}, prêt en ${minutes(known.prepMinutes * 60)}'
                      : known.openText,
                  style: context.text.labelLarge?.copyWith(color: ink),
                ),
                if (known.demo) ...[const SizedBox(height: 8), DemoTag(color: ink, text: 'Commerce de démo')],
              ],
            ),
          ),
          const SizedBox(width: 10),
          MotifBasin(known.motif, size: 76),
        ],
      ),
      footer: _Footer(shop: shop),
      body: LoadView(
        _shop,
        builder: (shop) {
          final sections = <String, List<Product>>{};
          for (final product in shop.products) {
            sections.putIfAbsent(product.section, () => []).add(product);
          }
          return sections.isEmpty
              ? const EmptyState(motif: 'milk', title: 'L’étal est encore vide')
              : ListView(
                  padding: const EdgeInsets.fromLTRB(Shape.page, 0, Shape.page, 24),
                  children: [
                    if (shop.description != null)
                      Padding(
                        padding: const EdgeInsets.only(top: 18),
                        child: Text(shop.description!, style: context.text.bodyLarge),
                      ),
                    for (final MapEntry(:key, :value) in sections.entries) ...[
                      SectionTitle(key, top: 22),
                      for (final product in value)
                        _ProductRow(product, onChanged: (quantity) => _put(shop, product, quantity)),
                    ],
                  ],
                );
        },
      ),
    );
  });
}

class _ProductRow extends StatelessWidget {
  const _ProductRow(this.product, {required this.onChanged});
  final Product product;
  final ValueChanged<int> onChanged;

  @override
  Widget build(BuildContext context) {
    final soft = context.scheme.onSurfaceVariant;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 8),
      child: Row(
        children: [
          MotifBasin(product.motif, photo: product.photo, size: 68, dim: !product.available),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  product.name,
                  style: context.text.titleMedium?.copyWith(color: product.available ? null : soft),
                ),
                if (product.description != null)
                  Padding(
                    padding: const EdgeInsets.only(top: 1),
                    child: Text(
                      product.description!,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: context.text.bodySmall?.copyWith(color: soft),
                    ),
                  ),
                const SizedBox(height: 5),
                Text(
                  product.available ? francs(product.price) : 'Épuisé',
                  style: context.code(19, color: product.available ? null : context.colors.clay),
                ),
              ],
            ),
          ),
          const SizedBox(width: 10),
          if (product.available)
            Obx(
              () => QuantityStepper(
                id: 'product-${slug(product.name)}',
                name: product.name,
                value: Cart.to.of(product.id),
                onChanged: onChanged,
              ),
            ),
        ],
      ),
    );
  }
}

/// Le panier, ou la raison pour laquelle on ne peut pas commander.
class _Footer extends StatelessWidget {
  const _Footer({required this.shop});
  final Shop? shop;

  @override
  Widget build(BuildContext context) => Obx(() {
    final shop = this.shop;
    final cart = Cart.to;
    final mine = cart.shop.value?.id == shop?.id && cart.count > 0;
    if (shop == null || !mine) {
      return shop == null || (shop.open && shop.delivers != false)
          ? const SizedBox.shrink()
          : _Notice(shop: shop);
    }
    if (!shop.open || shop.delivers == false) return _Notice(shop: shop);
    return EnamelButton(
      id: 'open-cart',
      icon: IconsaxPlusLinear.bag_2,
      label: 'Voir le panier (${cart.count})',
      trailing: francs(cart.total),
      onPressed: () => go<void>(context, const CheckoutScreen()),
    );
  });
}

class _Notice extends StatelessWidget {
  const _Notice({required this.shop});
  final Shop shop;

  @override
  Widget build(BuildContext context) => Row(
    children: [
      Expanded(
        child: Text(
          !shop.open
              ? '${shop.openText}. Vous pouvez déjà regarder l’étal.'
              : 'Ne livre pas jusqu’à ${MarketController.to.spot.value?.place.label ?? 'vous'}.',
          style: context.text.titleSmall?.copyWith(color: context.colors.clay),
        ),
      ),
      if (shop.open)
        TextButton(
          onPressed: () async {
            final next = await chooseSpot(context, title: 'Livrer où\u00a0?');
            if (next != null) MarketController.to.deliverTo(next);
          },
          child: const Text('Changer l’adresse'),
        ),
    ],
  );
}
