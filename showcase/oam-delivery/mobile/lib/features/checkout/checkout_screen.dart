import 'dart:async';

import 'package:flutter/material.dart';
import 'package:get/get.dart';
import 'package:oam_delivery/common/go.dart';
import 'package:oam_delivery/common/widgets/app_page.dart';
import 'package:oam_delivery/common/widgets/basin.dart';
import 'package:oam_delivery/common/widgets/enamel.dart';
import 'package:oam_delivery/common/widgets/fields.dart';
import 'package:oam_delivery/common/widgets/states.dart';
import 'package:oam_delivery/data/repositories/orders.dart';
import 'package:oam_delivery/data/services/api.dart';
import 'package:oam_delivery/features/account/sign_in.dart';
import 'package:oam_delivery/features/checkout/quote_view.dart';
import 'package:oam_delivery/features/checkout/spot_line.dart';
import 'package:oam_delivery/features/market/cart.dart';
import 'package:oam_delivery/features/market/market_controller.dart';
import 'package:oam_delivery/features/orders/order_screen.dart';
import 'package:oam_delivery/features/orders/orders_controller.dart';
import 'package:oam_delivery/utils/device/haptics.dart';
import 'package:oam_delivery/utils/format.dart';
import 'package:oam_delivery/utils/theme/design_tokens.dart';

/// Le panier, l'adresse, le prix : tout ce qu'il faut voir avant de commander.
class CheckoutScreen extends StatefulWidget {
  const CheckoutScreen({super.key});
  @override
  State<CheckoutScreen> createState() => _CheckoutScreenState();
}

class _CheckoutScreenState extends State<CheckoutScreen> {
  final _cart = Cart.to;
  final _market = MarketController.to;
  late final _quote = QuoteAsk(() {
    final spot = _market.spot.value, shop = _cart.shop.value;
    if (spot == null || shop == null || _cart.count == 0 || Api.to.me.value == null) return null;
    return OrdersRepository.quoteShop(shop.id, Map.of(_cart.items), spot);
  });
  final _workers = <Worker>[];
  bool _sending = false;

  @override
  void initState() {
    super.initState();
    _workers
      ..add(debounce(_cart.items, (_) => _quote(), time: const Duration(milliseconds: 400)))
      ..add(everAll([_market.spot, Api.to.me], (_) => _quote()));
    _quote();
  }

  @override
  void dispose() {
    for (final worker in _workers) {
      worker.dispose();
    }
    super.dispose();
  }

  Future<void> _order() async {
    final option = _quote.option;
    if (option == null) return;
    setState(() => _sending = true);
    try {
      final order = await OrdersRepository.create(option.id);
      await Haptics.success();
      _cart.clear();
      OrdersController.to.put(order);
      if (!mounted) return;
      Navigator.of(context).popUntil((route) => route.isFirst);
      unawaited(go<void>(context, OrderScreen(id: order.id, order: order)));
    } on ApiException catch (error) {
      if (mounted) tell(context, error.message);
      // Le prix, un produit ou l'heure a changé : le serveur redit où on en est.
      if (error.status == 409) unawaited(_quote());
    } on OfflineException {
      if (mounted) {
        tell(context, 'Pas de réseau. Touchez encore : vous ne commanderez pas deux fois.');
      }
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) => Obx(() {
    final shop = _cart.shop.value;
    final signedIn = Api.to.me.value != null;
    final option = _quote.option;
    return AppPage(
      title: 'Votre panier',
      footer: shop == null
          ? null
          : !signedIn
          ? EnamelButton(
              id: 'checkout-sign-in',
              label: 'Entrer pour commander',
              onPressed: () => ensureSignedIn(context),
            )
          : EnamelButton(
              id: 'order-send',
              label: 'Commander',
              trailing: option == null ? null : francs(option.total),
              busy: _sending,
              onPressed: option == null || _quote.busy.value ? null : _order,
            ),
      body: shop == null
          ? const EmptyState(
              motif: 'milk',
              title: 'Le panier est vide',
              text: 'Remplissez-le chez un commerce du marché.',
            )
          : ListView(
              padding: const EdgeInsets.fromLTRB(Shape.page, 0, Shape.page, 20),
              children: [
                SectionTitle(shop.name, top: 20),
                for (final product in _cart.products)
                  Padding(
                    padding: const EdgeInsets.symmetric(vertical: 6),
                    child: Row(
                      children: [
                        MotifBasin(product.motif, photo: product.photo, size: 48),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(product.name, style: context.text.titleSmall),
                              const SizedBox(height: 3),
                              Text(
                                francs(product.price * _cart.of(product.id)),
                                style: context.code(17, color: context.scheme.onSurfaceVariant),
                              ),
                            ],
                          ),
                        ),
                        QuantityStepper(
                          id: 'cart-${slug(product.name)}',
                          name: product.name,
                          value: _cart.of(product.id),
                          onChanged: (quantity) => _cart.put(shop, product, quantity),
                        ),
                      ],
                    ),
                  ),
                const SectionTitle('Livraison'),
                SpotLine(
                  id: 'checkout-spot',
                  title: 'Livrer où\u00a0?',
                  spot: _market.spot.value,
                  onChanged: _market.deliverTo,
                ),
                const SectionTitle('Le prix'),
                QuoteView(
                  _quote,
                  waiting: _market.spot.value == null
                      ? 'Dites où livrer : la distance et le prix s’afficheront ici.'
                      : 'Entrez dans votre compte pour voir le prix de la livraison.',
                ),
              ],
            ),
    );
  });
}
