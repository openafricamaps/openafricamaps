import 'package:flutter/material.dart';
import 'package:get/get.dart';
import 'package:iconsax_plus/iconsax_plus.dart';
import 'package:oam_delivery/common/widgets/enamel.dart';
import 'package:oam_delivery/data/models/models.dart';
import 'package:oam_delivery/data/services/api.dart';
import 'package:oam_delivery/features/account/account_screen.dart';
import 'package:oam_delivery/features/courier/board_screen.dart';
import 'package:oam_delivery/features/courier/courier_controller.dart';
import 'package:oam_delivery/features/courier/earnings_screen.dart';
import 'package:oam_delivery/features/courier/tour_screen.dart';
import 'package:oam_delivery/features/market/market_screen.dart';
import 'package:oam_delivery/features/orders/orders_controller.dart';
import 'package:oam_delivery/features/orders/orders_screen.dart';
import 'package:oam_delivery/features/parcel/parcel_screen.dart';
import 'package:oam_delivery/utils/device/haptics.dart';
import 'package:oam_delivery/utils/theme/design_tokens.dart';
import 'package:oam_delivery/utils/theme/motion.dart';

typedef _Tab = ({
  String id,
  String label,
  IconData icon,
  IconData bold,
  Widget screen,
  int Function()? badge,
});

/// Deux métiers, une application : le compte décide de ce qu'on voit.
class Shell extends StatelessWidget {
  const Shell({super.key});

  @override
  Widget build(BuildContext context) => Obx(() {
    final me = Api.to.me.value;
    final courier = me?.role == Role.courier;
    return switch (me?.role) {
      Role.merchant || Role.admin => _OtherDoor(me!),
      _ => _Tabs(
        // Un autre compte, un autre bureau : rien ne reste de l'écran d'avant.
        key: ValueKey(courier ? me!.id : 'client'),
        tabs: courier
            ? [
                (
                  id: 'tour',
                  label: 'Tournée',
                  icon: IconsaxPlusLinear.routing_2,
                  bold: IconsaxPlusBold.routing_2,
                  screen: const TourScreen(),
                  badge: null,
                ),
                (
                  id: 'board',
                  label: 'À prendre',
                  icon: IconsaxPlusLinear.box_1,
                  bold: IconsaxPlusBold.box_1,
                  screen: const BoardScreen(),
                  badge: () => CourierController.to.board.value.value?.length ?? 0,
                ),
                (
                  id: 'earnings',
                  label: 'Gains',
                  icon: IconsaxPlusLinear.money_3,
                  bold: IconsaxPlusBold.money_3,
                  screen: const EarningsScreen(),
                  badge: null,
                ),
                (
                  id: 'me',
                  label: 'Moi',
                  icon: IconsaxPlusLinear.user,
                  bold: IconsaxPlusBold.user,
                  screen: const AccountScreen(),
                  badge: null,
                ),
              ]
            : [
                (
                  id: 'market',
                  label: 'Marché',
                  icon: IconsaxPlusLinear.shop,
                  bold: IconsaxPlusBold.shop,
                  screen: const MarketScreen(),
                  badge: null,
                ),
                (
                  id: 'parcel',
                  label: 'Envoyer',
                  icon: IconsaxPlusLinear.box_1,
                  bold: IconsaxPlusBold.box_1,
                  screen: const ParcelScreen(),
                  badge: null,
                ),
                (
                  id: 'orders',
                  label: 'Commandes',
                  icon: IconsaxPlusLinear.receipt_text,
                  bold: IconsaxPlusBold.receipt_text,
                  screen: const OrdersScreen(),
                  badge: () => OrdersController.to.live.values.where((order) => !order.status.isOver).length,
                ),
                (
                  id: 'me',
                  label: 'Moi',
                  icon: IconsaxPlusLinear.user,
                  bold: IconsaxPlusBold.user,
                  screen: const AccountScreen(),
                  badge: null,
                ),
              ],
      ),
    };
  });
}

/// Un commerçant ou un administrateur : son outil est ailleurs, on le dit.
class _OtherDoor extends StatelessWidget {
  const _OtherDoor(this.me);
  final Me me;

  @override
  Widget build(BuildContext context) => Scaffold(
    body: SafeArea(
      child: Center(
        child: Padding(
          padding: const EdgeInsets.all(28),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                me.role == Role.merchant
                    ? 'Votre étal se tient dans la console'
                    : 'L’administration est dans la console',
                textAlign: TextAlign.center,
                style: context.sign(24),
              ),
              const SizedBox(height: 12),
              Text(
                'Ouvrez-la sur un ordinateur ou une tablette, avec le même numéro. Cette application sert à '
                'commander et à livrer.',
                textAlign: TextAlign.center,
                style: context.text.bodyLarge,
              ),
              const SizedBox(height: 22),
              EnamelButton(id: 'sign-out', label: 'Changer de compte', onPressed: Api.to.leave),
            ],
          ),
        ),
      ),
    ),
  );
}

class _Tabs extends StatefulWidget {
  const _Tabs({super.key, required this.tabs});
  final List<_Tab> tabs;
  @override
  State<_Tabs> createState() => _TabsState();
}

class _TabsState extends State<_Tabs> {
  int _index = 0;
  final _seen = <int>{0};

  @override
  Widget build(BuildContext context) => Scaffold(
    body: IndexedStack(
      index: _index,
      children: [
        for (final (index, tab) in widget.tabs.indexed)
          // Un onglet jamais ouvert ne lit rien, et sa carte ne tourne pas.
          _seen.contains(index)
              ? TickerMode(
                  enabled: index == _index,
                  child: ExcludeFocus(excluding: index != _index, child: tab.screen),
                )
              : const SizedBox.shrink(),
      ],
    ),
    bottomNavigationBar: SafeArea(
      top: false,
      child: Container(
        decoration: BoxDecoration(
          color: context.scheme.surface,
          border: Border(top: BorderSide(color: context.scheme.outlineVariant)),
        ),
        padding: const EdgeInsets.fromLTRB(4, 7, 4, 7),
        child: Center(
          heightFactor: 1,
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 640),
            child: Row(
              children: [
                for (final (index, tab) in widget.tabs.indexed)
                  Expanded(
                    child: _TabButton(
                      tab,
                      active: index == _index,
                      onTap: () {
                        if (index == _index) return;
                        Haptics.select();
                        setState(() {
                          _index = index;
                          _seen.add(index);
                        });
                      },
                    ),
                  ),
              ],
            ),
          ),
        ),
      ),
    ),
  );
}

/// L'onglet ouvert est posé dans une petite cuvette bissap, avec son liseré.
class _TabButton extends StatelessWidget {
  const _TabButton(this.tab, {required this.active, required this.onTap});
  final _Tab tab;
  final bool active;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Obx(() {
    final badge = tab.badge?.call() ?? 0;
    // Lu même sans pastille : `Obx` demande au moins une valeur observée.
    Api.to.reachable.value;
    return Named(
      id: 'tab-${tab.id}',
      button: true,
      selected: active,
      child: InkWell(
        borderRadius: BorderRadius.circular(Shape.control),
        onTap: onTap,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Badge(
              isLabelVisible: badge > 0,
              backgroundColor: context.colors.clay,
              textColor: context.scheme.surface,
              label: Text('$badge'),
              child: AnimatedContainer(
                duration: Motion.of(context, Motion.quick),
                width: 58,
                height: 34,
                decoration: BoxDecoration(
                  color: active ? context.scheme.primary : Colors.transparent,
                  borderRadius: BorderRadius.circular(17),
                ),
                child: CustomPaint(
                  painter: active
                      ? Liner(color: context.scheme.onPrimary.withValues(alpha: 0.45), radius: 17, inset: 3)
                      : null,
                  child: Icon(
                    active ? tab.bold : tab.icon,
                    size: 21,
                    color: active ? context.scheme.onPrimary : context.scheme.onSurfaceVariant,
                  ),
                ),
              ),
            ),
            const SizedBox(height: 4),
            Text(
              tab.label,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              textScaler: MediaQuery.textScalerOf(context).clamp(maxScaleFactor: 1.3),
              style: context.text.labelSmall?.copyWith(
                color: active ? context.scheme.primary : context.scheme.onSurfaceVariant,
              ),
            ),
          ],
        ),
      ),
    );
  });
}
