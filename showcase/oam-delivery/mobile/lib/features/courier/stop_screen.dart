import 'package:flutter/material.dart';
import 'package:get/get.dart';
import 'package:iconsax_plus/iconsax_plus.dart';
import 'package:oam_delivery/common/call.dart';
import 'package:oam_delivery/common/go.dart';
import 'package:oam_delivery/common/widgets/app_page.dart';
import 'package:oam_delivery/common/widgets/basin.dart';
import 'package:oam_delivery/common/widgets/enamel.dart';
import 'package:oam_delivery/common/widgets/fields.dart';
import 'package:oam_delivery/common/widgets/states.dart';
import 'package:oam_delivery/common/widgets/tags.dart';
import 'package:oam_delivery/data/models/models.dart';
import 'package:oam_delivery/data/services/api.dart';
import 'package:oam_delivery/data/services/outbox.dart';
import 'package:oam_delivery/features/courier/courier_controller.dart';
import 'package:oam_delivery/features/courier/navigation_screen.dart';
import 'package:oam_delivery/features/courier/notices.dart';
import 'package:oam_delivery/utils/device/haptics.dart';
import 'package:oam_delivery/utils/format.dart';
import 'package:oam_delivery/utils/theme/design_tokens.dart';

/// Un arrêt : qui appeler, quoi prendre, et la remise prouvée par le code.
class StopScreen extends StatefulWidget {
  const StopScreen({super.key, required this.stopId});
  final String stopId;
  @override
  State<StopScreen> createState() => _StopScreenState();
}

class _StopScreenState extends State<StopScreen> {
  final _courier = CourierController.to;

  /// L'arrêt quitte la tournée quand il est fini : on garde son dernier état
  /// le temps de fermer l'écran.
  TourStop? _last;
  String? _busy, _failure;
  String _code = '';

  Future<void> _run(String action, StopOrder order, String label, {Json? body}) async {
    setState(() {
      _busy = '$action ${order.id}';
      _failure = null;
    });
    try {
      await _courier.run(FieldStep(orderId: order.id, action: action, label: label, body: body));
      if (!mounted) return;
      if (_courier.stops.every((stop) => stop.id != widget.stopId)) {
        if (action == 'deliver') tell(context, 'Remise. Bravo\u00a0!');
        Navigator.of(context).popUntil((route) => route.isFirst);
      }
    } on ApiException catch (error) {
      await Haptics.error();
      if (!mounted) return;
      setState(() {
        _failure = error.message;
        _code = '';
      });
    } finally {
      if (mounted) setState(() => _busy = null);
    }
  }

  void _type(String digit) {
    if (_busy != null) return;
    Haptics.select();
    setState(() {
      _failure = null;
      _code = digit.isEmpty
          ? _code.substring(0, _code.isEmpty ? 0 : _code.length - 1)
          : _code.length < 4
          ? _code + digit
          : _code;
    });
  }

  @override
  Widget build(BuildContext context) => Obx(() {
    final stop = _courier.stops.where((one) => one.id == widget.stopId).firstOrNull ?? _last;
    if (stop == null) {
      return const AppPage(
        title: 'Arrêt',
        body: EmptyState(motif: 'door', title: 'Cet arrêt n’est plus dans votre tournée'),
      );
    }
    _last = stop;
    final order = stop.orders.first;
    return AppPage(
      title: stop.isPickup ? 'Prendre' : 'Remettre',
      footer: stop.arrived
          ? (stop.isPickup
                ? null
                : EnamelButton(
                    id: 'deliver',
                    label: 'Remettre ${order.code}',
                    tone: Tone.leaf,
                    height: 62,
                    busy: _busy?.startsWith('deliver') ?? false,
                    onPressed: _code.length < 4
                        ? null
                        : () => _run('deliver', order, 'Remise de ${order.code}', body: {'code': _code}),
                  ))
          : Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                EnamelButton(
                  id: 'stop-go',
                  label: 'Y aller',
                  icon: IconsaxPlusLinear.routing_2,
                  onPressed: () => go<void>(context, NavigationScreen(stopId: stop.id)),
                ),
                const SizedBox(height: 8),
                EnamelButton(
                  id: 'stop-arrived',
                  label: 'Je suis arrivé',
                  tone: Tone.plain,
                  busy: _busy != null,
                  onPressed: () => _run(
                    stop.isPickup ? 'at-pickup' : 'at-door',
                    order,
                    'Arrivée chez ${stop.place.label}',
                  ),
                ),
              ],
            ),
      body: Column(
        children: [
          const CourierNotices(),
          Expanded(
            child: ListView(
              padding: const EdgeInsets.fromLTRB(Shape.page, 18, Shape.page, 20),
              children: [
                _Where(stop),
                if (stop.collect > 0) _Cash(stop),
                if (stop.arrived && !stop.isPickup) ...[
                  _CodePad(code: _code, failure: _failure, onType: _type),
                  _NobodyHome(
                    onReason: (reason) =>
                        _run('return', order, 'Retour de ${order.code}', body: {'reason': reason}),
                  ),
                ] else ...[
                  if (_failure != null)
                    Padding(
                      padding: const EdgeInsets.only(top: 14),
                      child: Semantics(
                        liveRegion: true,
                        child: Text(
                          _failure!,
                          style: context.text.titleSmall?.copyWith(color: context.scheme.error),
                        ),
                      ),
                    ),
                  const SectionTitle('À prendre et à porter'),
                  for (final order in stop.orders)
                    _OrderLine(
                      order,
                      stop: stop,
                      busy: _busy == 'pick-up ${order.id}',
                      onPicked: () => _run('pick-up', order, 'Prise de ${order.code}'),
                      onLeave: () => _run('leave', order, 'Abandon de ${order.code}'),
                    ),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  });
}

class _Where extends StatelessWidget {
  const _Where(this.stop);
  final TourStop stop;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      Row(
        children: [
          MotifBasin(stop.isPickup ? 'sack' : 'door', size: 72),
          const SizedBox(width: 16),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(stop.place.label, style: context.sign(23)),
                if (stop.place.detail.isNotEmpty) ...[
                  const SizedBox(height: 4),
                  Text(stop.place.detail, style: context.text.bodyLarge),
                ],
              ],
            ),
          ),
        ],
      ),
      if (stop.note != null)
        Container(
          margin: const EdgeInsets.only(top: 14),
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: context.scheme.primaryContainer,
            borderRadius: BorderRadius.circular(Shape.control),
          ),
          child: Text(
            '«\u00a0${stop.note}\u00a0»',
            style: context.text.titleMedium?.copyWith(color: context.scheme.onPrimaryContainer),
          ),
        ),
      const SizedBox(height: 14),
      Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(stop.contactName, style: context.text.titleMedium),
                Text(
                  phone(stop.contactPhone),
                  style: context.text.bodyMedium?.copyWith(color: context.scheme.onSurfaceVariant),
                ),
              ],
            ),
          ),
          CallButton(name: stop.contactName, number: stop.contactPhone),
        ],
      ),
    ],
  );
}

class _Cash extends StatelessWidget {
  const _Cash(this.stop);
  final TourStop stop;

  @override
  Widget build(BuildContext context) => MergeSemantics(
    child: Container(
      margin: const EdgeInsets.only(top: 18),
      padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 14),
      decoration: BoxDecoration(
        color: context.colors.leafSoft,
        borderRadius: BorderRadius.circular(Shape.card),
      ),
      child: Row(
        children: [
          Expanded(
            child: Text(
              'Recevoir en espèces',
              style: context.text.titleMedium?.copyWith(color: context.colors.leaf),
            ),
          ),
          Text(francs(stop.collect), style: context.code(36, color: context.colors.leaf)),
        ],
      ),
    ),
  );
}

class _OrderLine extends StatelessWidget {
  const _OrderLine(
    this.order, {
    required this.stop,
    required this.busy,
    required this.onPicked,
    required this.onLeave,
  });
  final StopOrder order;
  final TourStop stop;
  final bool busy;
  final VoidCallback onPicked, onLeave;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 10),
    child: Panel(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(child: Text(order.code, style: context.code(38))),
              if (stop.isPickup)
                order.ready
                    ? Tag(
                        'Prête',
                        ink: context.colors.leaf,
                        fill: context.colors.leafSoft,
                        icon: IconsaxPlusLinear.box_tick,
                      )
                    : Tag(
                        order.readyAt == null ? 'En préparation' : 'Prête vers ${clock(order.readyAt!)}',
                        ink: context.colors.clay,
                        fill: context.colors.claySoft,
                        icon: IconsaxPlusLinear.reserve,
                      ),
            ],
          ),
          const SizedBox(height: 8),
          Text(order.contents, style: context.text.bodyLarge),
          if (stop.isPickup) ...[
            const SizedBox(height: 14),
            if (stop.arrived)
              EnamelButton(
                id: 'pick-${order.code}',
                label: 'J’ai pris ${order.code}',
                tone: Tone.leaf,
                busy: busy,
                onPressed: onPicked,
              ),
            Named(
              id: 'leave-${order.code}',
              button: true,
              child: TextButton(
                style: TextButton.styleFrom(foregroundColor: context.scheme.error),
                onPressed: () async {
                  final sure = await openSheet<bool>(
                    context,
                    title: 'Laisser ${order.code}\u00a0?',
                    builder: (context) => Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Text('Un autre livreur sera appelé tout de suite.', style: context.text.bodyLarge),
                        const SizedBox(height: 18),
                        EnamelButton(
                          id: 'leave-confirm',
                          label: 'Laisser la course',
                          tone: Tone.danger,
                          onPressed: () => Navigator.pop(context, true),
                        ),
                        TextButton(onPressed: () => Navigator.pop(context), child: const Text('La garder')),
                      ],
                    ),
                  );
                  if (sure ?? false) onLeave();
                },
                child: const Text('Je ne peux pas la prendre'),
              ),
            ),
          ],
        ],
      ),
    ),
  );
}

/// Le code que le client dit : quatre cuvettes, et de grosses touches.
class _CodePad extends StatelessWidget {
  const _CodePad({required this.code, required this.failure, required this.onType});
  final String code;
  final String? failure;

  /// Vide : effacer le dernier chiffre.
  final ValueChanged<String> onType;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      const SectionTitle('Demandez le code au client'),
      Semantics(
        identifier: 'code-entry',
        label: 'Code : ${code.isEmpty ? 'vide' : code.split('').join(' ')}',
        child: ExcludeSemantics(
          child: Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              for (var i = 0; i < 4; i++)
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 5),
                  child: DigitBasin(
                    i < code.length ? code[i] : '',
                    size: 62,
                    active: i == code.length,
                    wrong: failure != null,
                  ),
                ),
            ],
          ),
        ),
      ),
      // Sa place est gardée : le clavier ne descend pas sous le doigt.
      ConstrainedBox(
        constraints: const BoxConstraints(minHeight: 42),
        child: Center(
          child: failure == null
              ? null
              : Semantics(
                  liveRegion: true,
                  identifier: 'code-failure',
                  child: Text(
                    failure!,
                    textAlign: TextAlign.center,
                    style: context.text.titleSmall?.copyWith(color: context.scheme.error),
                  ),
                ),
        ),
      ),
      for (final row in const [
        ['1', '2', '3'],
        ['4', '5', '6'],
        ['7', '8', '9'],
        [null, '0', ''],
      ])
        Row(
          children: [
            for (final key in row)
              Expanded(
                child: Padding(
                  padding: const EdgeInsets.all(4),
                  child: key == null
                      ? const SizedBox(height: 60)
                      : Named(
                          id: key.isEmpty ? 'key-erase' : 'key-$key',
                          button: true,
                          child: Material(
                            color: key.isEmpty ? Colors.transparent : context.scheme.surfaceContainer,
                            borderRadius: BorderRadius.circular(Shape.control),
                            clipBehavior: Clip.antiAlias,
                            child: InkWell(
                              onTap: () => onType(key),
                              child: SizedBox(
                                height: 60,
                                child: Center(
                                  child: key.isEmpty
                                      ? const Icon(IconsaxPlusLinear.arrow_left, semanticLabel: 'Effacer')
                                      : Text(key, style: context.code(30)),
                                ),
                              ),
                            ),
                          ),
                        ),
                ),
              ),
          ],
        ),
    ],
  );
}

class _NobodyHome extends StatelessWidget {
  const _NobodyHome({required this.onReason});
  final ValueChanged<String> onReason;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(top: 6),
    child: Named(
      id: 'nobody-home',
      button: true,
      child: TextButton(
        style: TextButton.styleFrom(foregroundColor: context.scheme.error),
        onPressed: () async {
          final reason = TextEditingController();
          final said = await openSheet<String>(
            context,
            title: 'Personne à la porte\u00a0?',
            builder: (context) => Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  'Appelez d’abord, et attendez quelques minutes. La commande repart ensuite avec vous.',
                  style: context.text.bodyLarge,
                ),
                const SizedBox(height: 16),
                LabeledField(
                  id: 'return-reason',
                  label: 'Ce qui s’est passé',
                  controller: reason,
                  hint: 'Téléphone éteint, portail fermé',
                  last: true,
                  maxLength: 200,
                ),
                EnamelButton(
                  id: 'return-confirm',
                  label: 'Repartir avec la commande',
                  tone: Tone.danger,
                  onPressed: () => Navigator.pop(
                    context,
                    reason.text.trim().isEmpty ? 'Personne à l’adresse.' : reason.text.trim(),
                  ),
                ),
                TextButton(onPressed: () => Navigator.pop(context), child: const Text('J’attends encore')),
              ],
            ),
          );
          if (said != null) onReason(said);
        },
        child: const Text('Personne ne répond'),
      ),
    ),
  );
}
