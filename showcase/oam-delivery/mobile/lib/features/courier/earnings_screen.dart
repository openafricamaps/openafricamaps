import 'dart:math';

import 'package:flutter/material.dart';
import 'package:get/get.dart';
import 'package:intl/intl.dart';
import 'package:oam_delivery/common/widgets/app_page.dart';
import 'package:oam_delivery/common/widgets/states.dart';
import 'package:oam_delivery/features/courier/courier_controller.dart';
import 'package:oam_delivery/features/orders/orders_screen.dart' show PastRow;
import 'package:oam_delivery/utils/device/haptics.dart';
import 'package:oam_delivery/utils/format.dart';
import 'package:oam_delivery/utils/theme/design_tokens.dart';
import 'package:oam_delivery/utils/theme/motion.dart';

/// Ce que le livreur a gagné, ce qu'il doit encore remettre, et ses courses.
class EarningsScreen extends StatefulWidget {
  const EarningsScreen({super.key});
  @override
  State<EarningsScreen> createState() => _EarningsScreenState();
}

class _EarningsScreenState extends State<EarningsScreen> {
  final _courier = CourierController.to;

  @override
  void initState() {
    super.initState();
    _refresh();
  }

  Future<void> _refresh() => Future.wait([_courier.earnings(), _courier.past()]);

  @override
  Widget build(BuildContext context) => Obx(
    () => AppPage(
      back: false,
      title: 'Gains',
      staleSince: _courier.earnings.staleSince.value,
      body: RefreshIndicator(
        color: context.scheme.primary,
        onRefresh: _refresh,
        child: LoadView(
          _courier.earnings,
          builder: (earnings) => ListView(
            padding: const EdgeInsets.fromLTRB(Shape.page, 18, Shape.page, 28),
            children: [
              MergeSemantics(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('Aujourd’hui', style: context.text.titleMedium),
                    const SizedBox(height: 4),
                    Text(
                      francs(earnings.today.amount),
                      style: context.code(58, color: context.scheme.primary),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      '${plural(earnings.today.count, 'course', 'courses')}. '
                      'Sept jours : ${francs(earnings.week.amount)} pour ${plural(earnings.week.count, 'course', 'courses')}.',
                      style: context.text.bodyLarge?.copyWith(color: context.scheme.onSurfaceVariant),
                    ),
                  ],
                ),
              ),
              const SectionTitle('Deux semaines'),
              _Bars(earnings.days),
              const SectionTitle('À remettre aux commerces'),
              if (earnings.owed.isEmpty)
                Text(
                  'Rien : tout l’argent des commandes a été remis.',
                  style: context.text.bodyLarge?.copyWith(color: context.scheme.onSurfaceVariant),
                )
              else
                for (final shop in earnings.owed)
                  MergeSemantics(
                    child: Padding(
                      padding: const EdgeInsets.symmetric(vertical: 8),
                      child: Row(
                        children: [
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(shop.name, style: context.text.titleSmall),
                                Text(
                                  plural(shop.count, 'commande', 'commandes'),
                                  style: context.text.bodySmall?.copyWith(
                                    color: context.scheme.onSurfaceVariant,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          Text(francs(shop.amount), style: context.code(24, color: context.colors.clay)),
                        ],
                      ),
                    ),
                  ),
              const SectionTitle('Mes courses'),
              LoadView(
                _courier.past,
                bones: const RowBones(rows: 3, basin: 50),
                builder: (page) {
                  final rows = [...page.rows, ..._courier.older];
                  return rows.isEmpty
                      ? Text(
                          'Votre première course apparaîtra ici.',
                          style: context.text.bodyLarge?.copyWith(color: context.scheme.onSurfaceVariant),
                        )
                      : Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            for (final (index, row) in rows.indexed) ...[
                              if (index == 0 || day(rows[index - 1].createdAt) != day(row.createdAt))
                                Padding(
                                  padding: EdgeInsets.only(top: index == 0 ? 0 : 14),
                                  child: Text(
                                    day(row.createdAt),
                                    style: context.text.labelMedium?.copyWith(
                                      color: context.scheme.onSurfaceVariant,
                                    ),
                                  ),
                                ),
                              PastRow(row, amount: row.fee, onTap: null),
                            ],
                            if (_courier.nextPage.value != null)
                              Padding(
                                padding: const EdgeInsets.only(top: 12),
                                child: OutlinedButton(
                                  onPressed: _courier.morePast,
                                  child: const Text('Voir les plus anciennes'),
                                ),
                              ),
                          ],
                        );
                },
              ),
            ],
          ),
        ),
      ),
    ),
  );
}

/// Quatorze jours, une seule teinte. On touche ou on glisse pour lire un jour ;
/// quatorze barres sont trop fines pour être quatorze boutons.
class _Bars extends StatefulWidget {
  const _Bars(this.days);
  final List<({DateTime day, int amount, int count})> days;
  @override
  State<_Bars> createState() => _BarsState();
}

class _BarsState extends State<_Bars> {
  late int _chosen = widget.days.length - 1;

  void _choose(int index) {
    final next = index.clamp(0, widget.days.length - 1);
    if (next == _chosen) return;
    Haptics.select();
    setState(() => _chosen = next);
  }

  String _say(int index) {
    final one = widget.days[index.clamp(0, widget.days.length - 1)];
    return '${DateFormat('EEEE d MMMM', 'fr').format(one.day)}, ${spokenFrancs(one.amount)}, '
        '${plural(one.count, 'course', 'courses')}';
  }

  @override
  Widget build(BuildContext context) {
    final days = widget.days;
    final most = days.map((one) => one.amount).fold(1, max);
    final chosen = days[_chosen];
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        ExcludeSemantics(
          child: Text(
            '${toBeginningOfSentenceCase(DateFormat('EEEE d MMMM', 'fr').format(chosen.day))} : '
            '${francs(chosen.amount)}, ${plural(chosen.count, 'course', 'courses')}',
            style: context.text.titleSmall,
          ),
        ),
        const SizedBox(height: 12),
        LayoutBuilder(
          builder: (context, box) {
            int at(double x) => (x / box.maxWidth * days.length).floor();
            return Semantics(
              identifier: 'earnings-bars',
              label: 'Gains par jour',
              value: _say(_chosen),
              increasedValue: _say(_chosen + 1),
              decreasedValue: _say(_chosen - 1),
              onIncrease: () => _choose(_chosen + 1),
              onDecrease: () => _choose(_chosen - 1),
              child: GestureDetector(
                behavior: HitTestBehavior.opaque,
                excludeFromSemantics: true,
                onTapDown: (touch) => _choose(at(touch.localPosition.dx)),
                onHorizontalDragUpdate: (touch) => _choose(at(touch.localPosition.dx)),
                child: SizedBox(
                  height: 148,
                  child: ExcludeSemantics(
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.end,
                      children: [
                        for (final (index, one) in days.indexed)
                          Expanded(
                            child: Column(
                              mainAxisAlignment: MainAxisAlignment.end,
                              children: [
                                AnimatedContainer(
                                  duration: Motion.of(context, Motion.fill),
                                  curve: Motion.curve,
                                  height: max(3, 116 * one.amount / most),
                                  margin: const EdgeInsets.symmetric(horizontal: 3),
                                  decoration: BoxDecoration(
                                    color: one.amount == 0
                                        ? context.colors.track
                                        : context.colors.rim.withValues(alpha: index == _chosen ? 1 : 0.45),
                                    borderRadius: const BorderRadius.vertical(top: Radius.circular(4)),
                                  ),
                                ),
                                const SizedBox(height: 7),
                                Text(
                                  DateFormat('EEEEE', 'fr').format(one.day).toUpperCase(),
                                  textScaler: TextScaler.noScaling,
                                  style: context.text.labelSmall?.copyWith(
                                    color: index == _chosen ? null : context.scheme.onSurfaceVariant,
                                  ),
                                ),
                              ],
                            ),
                          ),
                      ],
                    ),
                  ),
                ),
              ),
            );
          },
        ),
      ],
    );
  }
}
