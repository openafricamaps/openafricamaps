import 'package:flutter/material.dart';
import 'package:get/get.dart';
import 'package:iconsax_plus/iconsax_plus.dart';
import 'package:openafricamaps/openafricamaps.dart';
import 'package:openafricamaps_mobile/common/widgets/illustrations.dart';
import 'package:openafricamaps_mobile/common/widgets/map_button.dart';
import 'package:openafricamaps_mobile/common/widgets/map_theme.dart';
import 'package:openafricamaps_mobile/data/repositories/maps_repository.dart';
import 'package:openafricamaps_mobile/features/navigation/controllers/navigation_controller.dart';
import 'package:openafricamaps_mobile/features/navigation/widgets/maneuver_arrow.dart';
import 'package:openafricamaps_mobile/utils/constants/text_strings.dart';
import 'package:openafricamaps_mobile/utils/formatters/formatter.dart';
import 'package:openafricamaps_mobile/utils/theme/design_tokens.dart';
import 'package:pointer_interceptor/pointer_interceptor.dart';

/// Guidage : la prochaine manœuvre en haut, le temps restant en bas, la carte qui suit entre les deux.
class NavigationScreen extends GetView<NavigationController> {
  const NavigationScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: Stack(
        fit: StackFit.expand,
        children: [
          const _Map(),
          SafeArea(
            child: Padding(
              padding: EdgeInsets.all(context.gap(12)),
              child: Align(
                alignment: Alignment.topCenter,
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 560),
                  child: PointerInterceptor(child: const _Instruction()),
                ),
              ),
            ),
          ),
          Align(
            alignment: Alignment.bottomCenter,
            child: SafeArea(
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 560),
                child: Padding(
                  padding: EdgeInsets.all(context.gap(12)),
                  child: PointerInterceptor(
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      crossAxisAlignment: CrossAxisAlignment.end,
                      children: [
                        Row(
                          crossAxisAlignment: CrossAxisAlignment.end,
                          children: [
                            Expanded(
                              child: Align(
                                alignment: AlignmentDirectional.bottomStart,
                                child: OamCredits(client: controller.client, dark: context.mapTheme.isDark),
                              ),
                            ),
                            const _SideButtons(),
                          ],
                        ),
                        SizedBox(height: context.gap(12)),
                        const _Summary(),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _Map extends GetView<NavigationController> {
  const _Map();

  @override
  Widget build(BuildContext context) => Obx(() {
    final state = controller.state.value;
    final route = controller.route.value;
    return OamMap(
      client: controller.client,
      center: controller.trip.origin,
      zoom: 16,
      theme: context.mapTheme,
      lang: MapsRepository.lang,
      onReady: controller.onMapReady,
      onUserMove: controller.onUserMove,
      position: state.isOffRoute ? state.position : state.snappedPosition ?? controller.trip.origin,
      lines: [
        if (route != null)
          OamLine(id: 'trajet', points: route.points, color: context.scheme.primary, width: 8),
      ],
      markers: [
        OamMarker(
          id: 'arrivee',
          point: controller.trip.destination,
          label: controller.trip.destinationName,
          color: context.scheme.primary,
          radius: 11,
        ),
      ],
      showCredits: false,
    );
  });
}

class _SideButtons extends GetView<NavigationController> {
  const _SideButtons();

  @override
  Widget build(BuildContext context) => Obx(
    () => controller.arrived
        ? const SizedBox.shrink()
        : Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              MapButton(
                icon: controller.voice.value ? IconsaxPlusLinear.volume_high : IconsaxPlusLinear.volume_slash,
                label: controller.voice.value ? AppTexts.mute : AppTexts.unmute,
                onTap: controller.toggleVoice,
              ),
              if (!controller.following.value) ...[
                SizedBox(height: context.gap(8)),
                MapButton(icon: IconsaxPlusLinear.gps, label: AppTexts.recenter, onTap: controller.recenter),
              ],
            ],
          ),
  );
}

class _Instruction extends GetView<NavigationController> {
  const _Instruction();

  /// La consigne sans sa distance, déjà affichée en grand au-dessus.
  static String? _sentence(String? text) =>
      text == null || text.isEmpty ? null : text[0].toUpperCase() + text.substring(1);

  @override
  Widget build(BuildContext context) => Obx(() {
    final scheme = context.scheme;
    final text = Theme.of(context).textTheme;
    final state = controller.state.value;
    if (controller.arrived) return const SizedBox.shrink();
    if (controller.error.value case final message?) {
      return AppSurface(
        child: Row(
          children: [
            Expanded(child: Text(message, style: text.bodyLarge)),
            TextButton(onPressed: controller.begin, child: const Text(AppTexts.retry)),
          ],
        ),
      );
    }
    if (controller.route.value == null) {
      return AppSurface(
        child: Row(
          children: [
            const SizedBox.square(dimension: 20, child: CircularProgressIndicator(strokeWidth: 2)),
            SizedBox(width: context.gap(12)),
            const Expanded(child: Text(AppTexts.preparing)),
          ],
        ),
      );
    }

    final maneuver = state.nextManeuver;
    final distance = state.distanceToNextManeuverMeters;
    final after = maneuver?.secondary;
    final notice = state.isRerouting
        ? AppTexts.rerouting
        : state.isOffRoute
        ? AppTexts.offRoute
        : null;
    return Material(
      color: scheme.primary,
      borderRadius: BorderRadius.circular(context.shape.card),
      child: Padding(
        padding: EdgeInsets.all(context.gap(16)),
        child: Row(
          children: [
            ManeuverArrow(type: maneuver?.type, modifier: maneuver?.modifier, color: scheme.onPrimary),
            SizedBox(width: context.gap(16)),
            Expanded(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  if (notice == null && distance != null)
                    Text(
                      AppFormatter.distance(distance),
                      style: text.headlineSmall?.copyWith(
                        color: scheme.onPrimary,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  Text(
                    notice ?? _sentence(maneuver?.voiceInstruction) ?? AppTexts.keepGoing,
                    maxLines: 3,
                    overflow: TextOverflow.ellipsis,
                    style: text.titleMedium?.copyWith(color: scheme.onPrimary),
                  ),
                  if (notice == null && after != null)
                    Padding(
                      padding: EdgeInsets.only(top: context.gap(8)),
                      child: Row(
                        children: [
                          Text(AppTexts.then, style: text.labelLarge?.copyWith(color: scheme.onPrimary)),
                          SizedBox(width: context.gap(8)),
                          ManeuverArrow(
                            type: after.type,
                            modifier: after.modifier,
                            color: scheme.onPrimary,
                            size: 20,
                          ),
                        ],
                      ),
                    ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  });
}

class _Summary extends GetView<NavigationController> {
  const _Summary();

  @override
  Widget build(BuildContext context) => Obx(() {
    final text = Theme.of(context).textTheme;
    final state = controller.state.value;
    if (controller.arrived) {
      return AppSurface(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const DrawCheck(size: 56, haptic: false),
            SizedBox(height: context.gap(8)),
            Text(AppTexts.arrived, style: text.titleLarge),
            Text(controller.trip.destinationName, textAlign: TextAlign.center),
            SizedBox(height: context.gap(16)),
            FilledButton(onPressed: Get.back<void>, child: const Text(AppTexts.finish)),
          ],
        ),
      );
    }
    final known = controller.route.value != null;
    final arrival = state.arrivalTime;
    final details = [
      AppFormatter.distance(state.remainingDistanceMeters),
      if (arrival != null) '${AppTexts.arrivalAt} ${AppFormatter.time(arrival)}',
      if (controller.trip.simulated) AppTexts.simulationBadge,
    ].join(' · ');
    return AppSurface(
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  known
                      ? AppFormatter.duration(state.remainingDurationSeconds)
                      : controller.trip.destinationName,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: text.titleLarge,
                ),
                if (known)
                  Text(details, style: text.bodyMedium?.copyWith(color: context.scheme.onSurfaceVariant)),
              ],
            ),
          ),
          SizedBox(width: context.gap(12)),
          OutlinedButton(
            style: OutlinedButton.styleFrom(minimumSize: const Size(88, 48)),
            onPressed: Get.back<void>,
            child: const Text(AppTexts.stop),
          ),
        ],
      ),
    );
  });
}
