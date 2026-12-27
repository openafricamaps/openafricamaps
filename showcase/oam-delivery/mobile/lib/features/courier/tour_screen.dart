import 'package:flutter/material.dart';
import 'package:get/get.dart';
import 'package:iconsax_plus/iconsax_plus.dart';
import 'package:oam_delivery/common/go.dart';
import 'package:oam_delivery/common/widgets/app_page.dart';
import 'package:oam_delivery/common/widgets/basin.dart';
import 'package:oam_delivery/common/widgets/delivery_map.dart';
import 'package:oam_delivery/common/widgets/enamel.dart';
import 'package:oam_delivery/common/widgets/states.dart';
import 'package:oam_delivery/common/widgets/tags.dart';
import 'package:oam_delivery/data/models/models.dart';
import 'package:oam_delivery/data/services/tracker.dart';
import 'package:oam_delivery/features/courier/courier_controller.dart';
import 'package:oam_delivery/features/courier/navigation_screen.dart';
import 'package:oam_delivery/features/courier/notices.dart';
import 'package:oam_delivery/features/courier/stop_screen.dart';
import 'package:oam_delivery/features/places/place_picker.dart' show bamako;
import 'package:oam_delivery/utils/format.dart';
import 'package:oam_delivery/utils/theme/design_tokens.dart';

/// La tournée : l'arrêt d'après en grand, les suivants en chaîne.
class TourScreen extends StatelessWidget {
  const TourScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final courier = CourierController.to;
    return Obx(
      () => AppPage(
        back: false,
        staleSince: courier.tour.staleSince.value,
        header: const _Service(),
        body: Column(
          children: [
            const CourierNotices(),
            Expanded(
              child: LoadView(
                courier.state,
                builder: (state) => switch (state.review) {
                  Review.pending => const EmptyState(
                    motif: 'moto',
                    title: 'Votre dossier est à l’étude',
                    text: 'L’administration vérifie votre permis et votre véhicule. Vous pourrez livrer dès son accord.',
                  ),
                  Review.refused => EmptyState(
                    motif: 'moto',
                    title: 'Votre dossier n’est pas accepté',
                    text: state.reviewNote ?? 'Appelez l’équipe pour savoir quoi corriger.',
                  ),
                  Review.approved => LoadView(
                    courier.tour,
                    bones: const Padding(
                      padding: EdgeInsets.all(Shape.page),
                      child: RowBones(rows: 3, basin: 56),
                    ),
                    builder: (tour) => tour.stops.isEmpty ? _Waiting(state) : _Tour(tour),
                  ),
                },
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _Service extends StatelessWidget {
  const _Service();

  Future<void> _switch(BuildContext context, bool online) async {
    try {
      await CourierController.to.goOnline(online);
    } on Exception catch (error) {
      if (context.mounted) tell(context, '$error');
    }
  }

  @override
  Widget build(BuildContext context) => Obx(() {
    final courier = CourierController.to;
    final state = courier.state.value.value;
    final online = courier.online;
    final ink = context.colors.onPlate;
    return Row(
      children: [
        Expanded(
          child: Semantics(
            liveRegion: true,
            identifier: 'service-state',
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(online ? 'En service' : 'Hors service', style: context.sign(24, color: ink)),
                const SizedBox(height: 3),
                Text(
                  state == null
                      ? ' '
                      : online
                      ? '${plural(state.carriedOrders, 'commande', 'commandes')} sur ${state.maxOrders}'
                      : '${state.model}, ${state.plate}',
                  style: context.text.bodyMedium?.copyWith(color: ink.withValues(alpha: 0.86)),
                ),
                if (Tracker.to.simulated.value) ...[
                  const SizedBox(height: 6),
                  DemoTag(text: 'Simulation : trajet joué', color: ink),
                ],
              ],
            ),
          ),
        ),
        if (state?.review == Review.approved)
          EnamelButton(
            id: 'service-switch',
            label: online ? 'Arrêter' : 'Commencer',
            tone: online ? Tone.plain : Tone.leaf,
            busy: courier.switching.value,
            onPressed: () => _switch(context, !online),
          ),
      ],
    );
  });
}

class _Waiting extends StatelessWidget {
  const _Waiting(this.state);
  final CourierState state;

  @override
  Widget build(BuildContext context) => Obx(() {
    final around = CourierController.to.board.value.value?.length ?? 0;
    return EmptyState(
      motif: state.vehicle.name,
      title: state.online ? 'On vous appelle dès qu’il y a une course' : 'Prêt à rouler\u00a0?',
      text: !state.online
          ? 'Commencez votre service pour recevoir les courses autour de vous.'
          : around > 0
          ? '${plural(around, 'course attend', 'courses attendent')} déjà un livreur, dans «\u00a0À prendre\u00a0».'
          : 'Restez près du marché ou des restaurants : les courses partent de là.',
    );
  });
}

class _Tour extends StatelessWidget {
  const _Tour(this.tour);
  final Tour tour;

  @override
  Widget build(BuildContext context) {
    final first = tour.stops.first;
    return ListView(
      padding: const EdgeInsets.only(bottom: 28),
      children: [
        _TourMap(tour),
        Padding(
          padding: const EdgeInsets.fromLTRB(Shape.page, 16, Shape.page, 0),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              _NextStop(first, alone: tour.stops.length == 1),
              if (tour.stops.length > 1) ...[
                SectionTitle('Ensuite', trailing: _Total(tour)),
                for (final (index, stop) in tour.stops.indexed.skip(1))
                  _ChainLink(stop, number: index + 1, last: index == tour.stops.length - 1),
              ],
              if (tour.straight)
                Padding(
                  padding: const EdgeInsets.only(top: 14),
                  child: Text(
                    'Le service de cartes ne répond pas : l’ordre est donné à vol d’oiseau, sans durée.',
                    style: context.text.bodyMedium?.copyWith(color: context.colors.clay),
                  ),
                )
              else if (tour.carRoute)
                Padding(
                  padding: const EdgeInsets.only(top: 14),
                  child: Text(
                    'Trajet calculé pour une voiture : adaptez-le à votre véhicule.',
                    style: context.text.bodySmall?.copyWith(color: context.scheme.onSurfaceVariant),
                  ),
                ),
            ],
          ),
        ),
      ],
    );
  }
}

class _Total extends StatelessWidget {
  const _Total(this.tour);
  final Tour tour;

  @override
  Widget build(BuildContext context) => tour.distanceMeters == null || tour.durationSeconds == null
      ? const SizedBox.shrink()
      : Text(
          '${distance(tour.distanceMeters!)}, ${minutes(tour.durationSeconds!)}',
          style: context.text.labelMedium?.copyWith(color: context.scheme.onSurfaceVariant),
        );
}

class _TourMap extends StatelessWidget {
  const _TourMap(this.tour);
  final Tour tour;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.fromLTRB(8, 8, 8, 0),
    child: ClipRRect(
      borderRadius: BorderRadius.circular(Shape.plate),
      child: SizedBox(
        height: (MediaQuery.sizeOf(context).height * 0.27).clamp(180, 320),
        child: Obx(() {
          final fix = Tracker.to.fix.value;
          return DeliveryMap(
            label: 'Carte de la tournée : ${plural(tour.stops.length, 'arrêt', 'arrêts')}.',
            center: tour.stops.firstOrNull?.place.point ?? bamako,
            marks: [
              for (final stop in tour.stops)
                MapMark(
                  id: stop.id,
                  point: stop.place.point,
                  motif: stop.isPickup ? 'sack' : 'door',
                  size: stop == tour.stops.first ? 50 : 38,
                ),
            ],
            route: tour.route,
            vehicle: fix == null ? null : (point: fix.point, heading: fix.heading, motif: 'cap'),
            fit: [for (final stop in tour.stops) stop.place.point, ...tour.route.take(1)],
            padding: const EdgeInsets.all(40),
          );
        }),
      ),
    ),
  );
}

/// L'arrêt d'après : ce qu'on lit d'un coup d'œil au guidon.
class _NextStop extends StatelessWidget {
  const _NextStop(this.stop, {required this.alone});
  final TourStop stop;
  final bool alone;

  @override
  Widget build(BuildContext context) => Panel(
    padding: const EdgeInsets.all(16),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        StopSummary(stop, number: alone ? null : 1),
        const SizedBox(height: 16),
        if (stop.arrived)
          EnamelButton(
            id: 'stop-open',
            label: stop.isPickup ? 'Prendre les commandes' : 'Remettre au client',
            tone: Tone.leaf,
            height: 62,
            onPressed: () => go<void>(context, StopScreen(stopId: stop.id)),
          )
        else ...[
          EnamelButton(
            id: 'stop-go',
            label: 'Y aller',
            icon: IconsaxPlusLinear.routing_2,
            height: 62,
            onPressed: () => go<void>(context, NavigationScreen(stopId: stop.id)),
          ),
          const SizedBox(height: 8),
          Named(
            id: 'stop-details',
            button: true,
            child: OutlinedButton(
              onPressed: () => go<void>(context, StopScreen(stopId: stop.id)),
              child: const Text('Voir l’arrêt, appeler'),
            ),
          ),
        ],
      ],
    ),
  );
}

/// Un arrêt en trois lignes : quoi faire, où, et combien recevoir.
class StopSummary extends StatelessWidget {
  const StopSummary(this.stop, {super.key, this.number});
  final TourStop stop;
  final int? number;

  @override
  Widget build(BuildContext context) {
    final soft = context.scheme.onSurfaceVariant;
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (number == null)
          MotifBasin(stop.isPickup ? 'sack' : 'door', size: 60)
        else
          DigitBasin('$number', size: 60, active: true),
        const SizedBox(width: 14),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                stop.isPickup ? 'Prendre' : 'Remettre à ${stop.contactName}',
                style: context.text.labelMedium?.copyWith(
                  color: stop.isPickup ? context.colors.clay : context.colors.leaf,
                ),
              ),
              const SizedBox(height: 2),
              Text(stop.place.label, style: context.sign(20)),
              if (stop.place.detail.isNotEmpty) ...[
                const SizedBox(height: 3),
                Text(stop.place.detail, style: context.text.bodyMedium?.copyWith(color: soft)),
              ],
              const SizedBox(height: 8),
              Wrap(
                spacing: 12,
                runSpacing: 6,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  for (final order in stop.orders) Text(order.code, style: context.code(21)),
                  if (stop.collect > 0)
                    Tag(
                      'Recevoir ${francs(stop.collect)}',
                      ink: context.colors.leaf,
                      fill: context.colors.leafSoft,
                      icon: IconsaxPlusLinear.money_3,
                    ),
                  if (stop.arriveAt != null && !stop.arrived)
                    Text(
                      'vers ${clock(stop.arriveAt!)}',
                      style: context.text.labelMedium?.copyWith(color: soft),
                    ),
                ],
              ),
            ],
          ),
        ),
      ],
    );
  }
}

/// Un maillon de la chaîne des cuvettes.
class _ChainLink extends StatelessWidget {
  const _ChainLink(this.stop, {required this.number, required this.last});
  final TourStop stop;
  final int number;
  final bool last;

  @override
  Widget build(BuildContext context) => Named(
    id: 'stop-$number',
    button: true,
    child: InkWell(
      borderRadius: BorderRadius.circular(Shape.control),
      onTap: () => go<void>(context, StopScreen(stopId: stop.id)),
      child: Stack(
        children: [
          if (!last)
            Positioned(
              left: 28,
              top: 60,
              bottom: 0,
              child: Container(width: 4, color: context.colors.rim.withValues(alpha: 0.35)),
            ),
          Padding(
            padding: const EdgeInsets.only(top: 4, bottom: 16),
            child: StopSummary(stop, number: number),
          ),
        ],
      ),
    ),
  );
}
