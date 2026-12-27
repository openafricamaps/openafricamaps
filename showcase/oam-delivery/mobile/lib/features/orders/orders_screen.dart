import 'package:flutter/material.dart';
import 'package:get/get.dart';
import 'package:oam_delivery/common/go.dart';
import 'package:oam_delivery/common/widgets/app_page.dart';
import 'package:oam_delivery/common/widgets/basin.dart';
import 'package:oam_delivery/common/widgets/enamel.dart';
import 'package:oam_delivery/common/widgets/states.dart';
import 'package:oam_delivery/common/widgets/tags.dart';
import 'package:oam_delivery/data/models/models.dart';
import 'package:oam_delivery/data/services/api.dart';
import 'package:oam_delivery/features/account/sign_in.dart';
import 'package:oam_delivery/features/orders/order_screen.dart';
import 'package:oam_delivery/features/orders/order_words.dart';
import 'package:oam_delivery/features/orders/orders_controller.dart';
import 'package:oam_delivery/utils/format.dart';
import 'package:oam_delivery/utils/theme/design_tokens.dart';

class OrdersScreen extends StatelessWidget {
  const OrdersScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final orders = OrdersController.to;
    return Obx(() {
      if (Api.to.me.value == null) {
        return AppPage(
          back: false,
          title: 'Commandes',
          body: EmptyState(
            motif: 'rice',
            title: 'Suivez vos commandes ici',
            text: 'Entrez dans votre compte pour les retrouver.',
            action: EnamelButton(
              id: 'orders-sign-in',
              label: 'Entrer',
              onPressed: () => ensureSignedIn(context),
            ),
          ),
        );
      }
      final running = orders.live.values.where((order) => !order.status.isOver).toList()
        ..sort((a, b) => b.createdAt.compareTo(a.createdAt));
      final page = orders.past.value.value;
      final done = [
        for (final row in [...?page?.rows, ...orders.older])
          if (row.status.isOver) row,
      ];
      return AppPage(
        back: false,
        title: 'Commandes',
        staleSince: orders.active.staleSince.value ?? orders.past.staleSince.value,
        body: RefreshIndicator(
          color: context.scheme.primary,
          onRefresh: orders.refreshAll,
          child: LoadView(
            orders.past,
            builder: (_) => running.isEmpty && done.isEmpty
                ? ListView(
                    children: const [
                      EmptyState(
                        motif: 'rice',
                        title: 'Aucune commande',
                        text: 'La première apparaîtra ici, et vous suivrez le livreur en direct.',
                      ),
                    ],
                  )
                : ListView(
                    padding: const EdgeInsets.fromLTRB(Shape.page, 16, Shape.page, 28),
                    children: [
                      for (final order in running)
                        Padding(padding: const EdgeInsets.only(bottom: 10), child: _Running(order)),
                      if (done.isNotEmpty) SectionTitle('Avant', top: running.isEmpty ? 4 : 18),
                      for (final (index, row) in done.indexed) ...[
                        if (index == 0 || day(done[index - 1].createdAt) != day(row.createdAt))
                          Padding(
                            padding: EdgeInsets.only(top: index == 0 ? 0 : 16, bottom: 2),
                            child: Text(
                              day(row.createdAt),
                              style: context.text.labelMedium?.copyWith(
                                color: context.scheme.onSurfaceVariant,
                              ),
                            ),
                          ),
                        PastRow(row, onTap: () => go<void>(context, OrderScreen(id: row.id))),
                      ],
                      if (orders.next.value != null)
                        Padding(
                          padding: const EdgeInsets.only(top: 12),
                          child: OutlinedButton(
                            onPressed: orders.more,
                            child: const Text('Voir les plus anciennes'),
                          ),
                        ),
                    ],
                  ),
          ),
        ),
      );
    });
  }
}

/// Une commande en cours : le bord de la cuvette avance avec elle.
class _Running extends StatelessWidget {
  const _Running(this.order);
  final Order order;

  @override
  Widget build(BuildContext context) {
    final soft = context.scheme.onSurfaceVariant;
    return Obx(() {
      final eta = OrdersController.to.moves[order.id]?.eta ?? order.eta;
      return Panel(
        id: 'running-${order.code}',
        padding: const EdgeInsets.all(14),
        onTap: () => go<void>(context, OrderScreen(id: order.id, order: order)),
        child: Row(
          children: [
            RimProgress(share: progressOf(order), size: 86, child: MotifBasin(order.motif, size: 60)),
            const SizedBox(width: 16),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(headlineOf(order), style: context.sign(17.5)),
                  const SizedBox(height: 5),
                  Text(
                    eta != null && order.courier != null
                        ? '${order.title}, vers ${clock(eta.arriveAt)}'
                        : order.title,
                    style: context.text.bodyMedium?.copyWith(color: soft),
                  ),
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      Text(order.code, style: context.code(19)),
                      const Spacer(),
                      Text(francs(order.total), style: context.code(19)),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      );
    });
  }
}

/// Une commande finie, sur une ligne.
class PastRow extends StatelessWidget {
  const PastRow(this.row, {super.key, required this.onTap, this.amount});
  final OrderRow row;
  final VoidCallback? onTap;

  /// Ce que la ligne compte : la commande pour un client, la course pour un livreur.
  final int? amount;

  @override
  Widget build(BuildContext context) => Named(
    id: 'past-${row.code}',
    button: onTap != null,
    child: InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(Shape.control),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 9),
        child: Row(
          children: [
            MotifBasin(row.motif, size: 50, dim: row.status != OrderStatus.delivered),
            const SizedBox(width: 13),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    row.title,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: context.text.titleSmall,
                  ),
                  Text(
                    '${clock(row.createdAt)}, ${row.dropoffLabel}',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: context.text.bodySmall?.copyWith(color: context.scheme.onSurfaceVariant),
                  ),
                ],
              ),
            ),
            const SizedBox(width: 10),
            Column(
              crossAxisAlignment: CrossAxisAlignment.end,
              children: [
                if (row.status == OrderStatus.delivered)
                  Text(francs(amount ?? row.total), style: context.code(18))
                else
                  StatusTag(row.status),
              ],
            ),
          ],
        ),
      ),
    ),
  );
}
