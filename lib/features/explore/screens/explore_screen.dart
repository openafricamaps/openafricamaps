import 'package:flutter/material.dart';
import 'package:get/get.dart';
import 'package:iconsax_plus/iconsax_plus.dart';
import 'package:openafricamaps/openafricamaps.dart';
import 'package:openafricamaps_mobile/common/widgets/map_button.dart';
import 'package:openafricamaps_mobile/common/widgets/map_theme.dart';
import 'package:openafricamaps_mobile/common/widgets/responsive.dart';
import 'package:openafricamaps_mobile/data/repositories/maps_repository.dart';
import 'package:openafricamaps_mobile/features/explore/controllers/explore_controller.dart';
import 'package:openafricamaps_mobile/features/explore/widgets/explore_panel_view.dart';
import 'package:openafricamaps_mobile/features/explore/widgets/search_header.dart';
import 'package:openafricamaps_mobile/routes/app_routes.dart';
import 'package:openafricamaps_mobile/utils/constants/text_strings.dart';
import 'package:openafricamaps_mobile/utils/theme/design_tokens.dart';
import 'package:pointer_interceptor/pointer_interceptor.dart';

/// La carte plein écran. Sur téléphone le panneau monte du bas ; sur grand écran il reste à gauche.
class ExploreScreen extends GetView<ExploreController> {
  const ExploreScreen({super.key});

  static const double _sideWidth = 384;

  OamCredits _credits(BuildContext context) =>
      OamCredits(client: controller.client, dark: context.mapTheme.isDark);

  @override
  Widget build(BuildContext context) {
    final wide = context.windowSize.atLeastExpanded;
    final size = MediaQuery.sizeOf(context);
    final gap = context.gap(16);
    final maxPanel = size.height * (size.height < 500 ? 0.55 : 0.46);
    controller.mapPadding = () => wide
        ? EdgeInsets.fromLTRB(_sideWidth + 64, 64, 64, 64)
        : EdgeInsets.fromLTRB(40, 160, 40, controller.panel.value == ExplorePanel.none ? 48 : maxPanel + 24);

    return Obx(() {
      final open = controller.panel.value != ExplorePanel.none;
      return PopScope(
        canPop: !open,
        onPopInvokedWithResult: (popped, _) => popped ? null : controller.back(),
        child: Scaffold(
          resizeToAvoidBottomInset: false,
          body: Stack(
            fit: StackFit.expand,
            children: [
              const _Map(),
              if (wide)
                PositionedDirectional(
                  start: gap,
                  top: gap,
                  bottom: gap,
                  width: _sideWidth,
                  child: SafeArea(
                    child: Column(
                      children: [
                        const SearchHeader(),
                        SizedBox(height: context.gap(12)),
                        Flexible(child: open ? const ExplorePanelView() : const SizedBox.shrink()),
                      ],
                    ),
                  ),
                )
              else ...[
                Positioned(
                  left: 0,
                  right: 0,
                  bottom: 0,
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Padding(
                        padding: EdgeInsets.all(context.gap(8)),
                        child: SafeArea(top: false, bottom: !open, child: _credits(context)),
                      ),
                      if (open)
                        ConstrainedBox(
                          constraints: BoxConstraints(maxHeight: maxPanel),
                          child: const ExplorePanelView(sheet: true),
                        ),
                    ],
                  ),
                ),
                Align(
                  alignment: Alignment.topCenter,
                  child: SafeArea(
                    child: Padding(
                      padding: EdgeInsets.fromLTRB(gap, context.gap(8), gap, 0),
                      child: const SearchHeader(),
                    ),
                  ),
                ),
              ],
              if (wide)
                PositionedDirectional(
                  start: _sideWidth + gap * 1.5,
                  bottom: gap,
                  child: SafeArea(child: _credits(context)),
                ),
              if (wide || !open)
                PositionedDirectional(
                  end: gap,
                  bottom: gap,
                  child: const SafeArea(child: _MapButtons()),
                ),
            ],
          ),
        ),
      );
    });
  }
}

class _MapButtons extends GetView<ExploreController> {
  const _MapButtons();

  @override
  Widget build(BuildContext context) => PointerInterceptor(
    child: Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        MapButton(
          icon: IconsaxPlusLinear.setting_2,
          label: AppTexts.settingsTitle,
          onTap: () => Get.toNamed<void>(AppRoutes.settings),
        ),
        SizedBox(height: context.gap(8)),
        Obx(
          () => MapButton(
            icon: IconsaxPlusLinear.gps,
            label: AppTexts.myPosition,
            busy: controller.locating.value,
            onTap: controller.locate,
          ),
        ),
      ],
    ),
  );
}

class _Map extends GetView<ExploreController> {
  const _Map();

  @override
  Widget build(BuildContext context) {
    final scheme = context.scheme;
    return Obx(() {
      final selected = controller.selected.value;
      final panel = controller.panel.value;
      final trip = panel == ExplorePanel.trip;
      final chosen = controller.routeIndex.value;
      final routes = controller.routes;
      return OamMap(
        client: controller.client,
        center: ExploreController.start,
        theme: context.mapTheme,
        lang: MapsRepository.lang,
        style: controller.offline.style(context.mapTheme),
        onReady: controller.onMapReady,
        onLongPress: controller.describe,
        onMarkerTap: (marker) {
          for (final spot in controller.results) {
            if (spot.id == marker.id) return controller.select(spot);
          }
        },
        position: controller.position.value,
        showCredits: false,
        zones: [
          // La plus grande d'abord : la petite se dessine par-dessus.
          for (final zone in controller.reachable.reversed)
            OamZone(id: 'zone-${zone.minutes}', rings: zone.rings, color: scheme.primary, opacity: 0.16),
        ],
        lines: [
          for (final (i, route) in routes.indexed)
            if (i != chosen) OamLine(id: 'autre-$i', points: route.points, color: scheme.outline, width: 5),
          if (chosen < routes.length)
            OamLine(id: 'trajet', points: routes[chosen].points, color: scheme.primary, width: 6),
        ],
        markers: [
          if (panel == ExplorePanel.results)
            for (final spot in controller.results)
              OamMarker(id: spot.id, point: spot.point, label: spot.title, color: scheme.primary),
          if (trip)
            OamMarker(id: 'depart', point: controller.origin.point, color: scheme.onSurface, radius: 7),
          if (selected != null)
            OamMarker(
              id: 'choisi',
              point: selected.point,
              label: selected.id == 'point' ? null : selected.title,
              color: scheme.primary,
              radius: 11,
            ),
        ],
      );
    });
  }
}
