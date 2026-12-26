import 'package:flutter/material.dart';
import 'package:get/get.dart';
import 'package:iconsax_plus/iconsax_plus.dart';
import 'package:openafricamaps/openafricamaps.dart';
import 'package:openafricamaps_mobile/common/widgets/adaptive_platform.dart';
import 'package:openafricamaps_mobile/common/widgets/loaders.dart';
import 'package:openafricamaps_mobile/features/explore/controllers/explore_controller.dart';
import 'package:openafricamaps_mobile/features/explore/models/spot.dart';
import 'package:openafricamaps_mobile/features/explore/widgets/choice_pill.dart';
import 'package:openafricamaps_mobile/utils/constants/text_strings.dart';
import 'package:openafricamaps_mobile/utils/formatters/formatter.dart';
import 'package:openafricamaps_mobile/utils/theme/design_tokens.dart';
import 'package:pointer_interceptor/pointer_interceptor.dart';
import 'package:url_launcher/url_launcher.dart';

/// Le panneau : résultats, lieu ou trajet.
class ExplorePanelView extends GetView<ExploreController> {
  const ExplorePanelView({super.key, this.sheet = false});

  /// Collé au bas de l'écran (téléphone) au lieu de flotter (grand écran).
  final bool sheet;

  @override
  Widget build(BuildContext context) {
    final scheme = context.scheme;
    final radius = Radius.circular(sheet ? context.shape.sheet : context.shape.card);
    return PointerInterceptor(
      child: Material(
        color: scheme.surfaceContainer,
        shape: RoundedRectangleBorder(
          borderRadius: sheet ? BorderRadius.vertical(top: radius) : BorderRadius.all(radius),
          side: BorderSide(color: scheme.outlineVariant, width: context.shape.borderWidth),
        ),
        clipBehavior: Clip.antiAlias,
        child: SafeArea(
          top: false,
          bottom: sheet,
          child: Obx(
            () => switch (controller.panel.value) {
              ExplorePanel.results => const _Results(),
              ExplorePanel.spot => const _SpotDetails(),
              ExplorePanel.trip => const _TripDetails(),
              ExplorePanel.none => const SizedBox(width: double.infinity),
            },
          ),
        ),
      ),
    );
  }
}

class _Results extends GetView<ExploreController> {
  const _Results();

  @override
  Widget build(BuildContext context) => Obx(() {
    if (controller.error.value case final message?) return _Problem(message);
    final results = controller.results;
    return LoadingSwitcher(
      loading: controller.loading.value && results.isEmpty,
      loader: const SkeletonRows(count: 2),
      content: results.isEmpty && !controller.loading.value
          ? const _Message(title: AppTexts.noResultTitle, text: AppTexts.noResultMessage)
          : ListView.builder(
              shrinkWrap: true,
              padding: EdgeInsets.symmetric(vertical: context.gap(8)),
              itemCount: results.length,
              itemBuilder: (_, i) => _ResultTile(results[i]),
            ),
    );
  });
}

class _ResultTile extends GetView<ExploreController> {
  const _ResultTile(this.spot);

  final Spot spot;

  @override
  Widget build(BuildContext context) {
    final distance = spot.place?.distanceMeters;
    return ListTile(
      leading: Icon(IconsaxPlusLinear.location, color: context.scheme.primary),
      title: Text(spot.title, maxLines: 1, overflow: TextOverflow.ellipsis),
      subtitle: spot.subtitle == null
          ? null
          : Text(spot.subtitle!, maxLines: 1, overflow: TextOverflow.ellipsis),
      trailing: distance == null ? null : Text(AppFormatter.distance(distance)),
      onTap: () => controller.select(spot),
    );
  }
}

class _SpotDetails extends GetView<ExploreController> {
  const _SpotDetails();

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final muted = context.scheme.onSurfaceVariant;
    return Obx(() {
      final spot = controller.selected.value;
      if (spot == null) return const SizedBox.shrink();
      final place = spot.place;
      final open = place?.isOpenNow;
      return _Scroll(
        children: [
          _Header(title: spot.title, subtitle: spot.subtitle),
          if (controller.loading.value)
            Padding(
              padding: EdgeInsets.only(top: context.gap(12)),
              child: const LinearProgressIndicator(minHeight: 2),
            ),
          if (controller.error.value case final message?)
            Padding(
              padding: EdgeInsets.only(top: context.gap(12)),
              child: Text(message, style: text.bodyMedium?.copyWith(color: context.scheme.error)),
            ),
          if (open != null)
            _Line(
              icon: IconsaxPlusLinear.clock_1,
              text: open ? AppTexts.openNow : AppTexts.closedNow,
              color: open ? context.colors.success : muted,
            ),
          if (place?.address case final address?)
            _Line(icon: IconsaxPlusLinear.location, text: address, color: muted),
          if (place?.phone case final phone?) _Line(icon: IconsaxPlusLinear.call, text: phone, color: muted),
          SizedBox(height: context.gap(16)),
          FilledButton.icon(
            onPressed: controller.openTrip,
            icon: const Icon(IconsaxPlusLinear.routing_2),
            label: const Text(AppTexts.goThere),
          ),
          SizedBox(height: context.gap(8)),
          Wrap(
            spacing: context.gap(8),
            runSpacing: context.gap(4),
            children: [
              TextButton.icon(
                onPressed: controller.leaveFromSelected,
                icon: const Icon(IconsaxPlusLinear.flag),
                label: const Text(AppTexts.leaveFromHere),
              ),
              TextButton.icon(
                onPressed: controller.toggleReachable,
                icon: Icon(
                  controller.reachable.isEmpty ? IconsaxPlusLinear.timer_1 : IconsaxPlusBold.timer_1,
                ),
                label: const Text(AppTexts.reachable),
              ),
              if (place?.phone case final phone?)
                TextButton.icon(
                  onPressed: () => launchUrl(Uri(scheme: 'tel', path: phone.replaceAll(' ', ''))),
                  icon: const Icon(IconsaxPlusLinear.call),
                  label: const Text(AppTexts.call),
                ),
            ],
          ),
        ],
      );
    });
  }
}

class _TripDetails extends GetView<ExploreController> {
  const _TripDetails();

  static const Map<TransportMode, (String, IconData)> _modes = {
    TransportMode.driving: (AppTexts.driving, IconsaxPlusLinear.car),
    TransportMode.motorcycle: (AppTexts.motorcycle, IconsaxPlusLinear.routing),
    TransportMode.tricycle: (AppTexts.tricycle, IconsaxPlusLinear.smart_car),
    TransportMode.truck: (AppTexts.truck, IconsaxPlusLinear.truck),
    TransportMode.walking: (AppTexts.walking, IconsaxPlusLinear.user),
    TransportMode.cycling: (AppTexts.cycling, IconsaxPlusLinear.activity),
  };

  @override
  Widget build(BuildContext context) => Obx(() {
    final routes = controller.routes;
    final chosen = controller.routeIndex.value;
    final ready = routes.isNotEmpty && !controller.loading.value;
    return _Scroll(
      footer: Row(
        children: [
          Expanded(
            child: OutlinedButton(
              onPressed: ready ? () => controller.startTrip(simulated: true) : null,
              child: const Text(AppTexts.simulate),
            ),
          ),
          SizedBox(width: context.gap(12)),
          Expanded(
            child: FilledButton(
              onPressed: ready ? () => controller.startTrip(simulated: false) : null,
              child: const Text(AppTexts.start),
            ),
          ),
        ],
      ),
      children: [
        _Header(
          title: controller.selected.value?.title ?? '',
          subtitle: '${AppTexts.from} : ${controller.origin.title}',
        ),
        SizedBox(height: context.gap(12)),
        if (controller.modes.length > 1)
          Wrap(
            spacing: context.gap(8),
            runSpacing: context.gap(8),
            children: [
              for (final mode in controller.modes)
                SizedBox(
                  height: MediaQuery.textScalerOf(context).scale(20) + 28,
                  child: ChoicePill(
                    icon: _modes[mode]!.$2,
                    label: _modes[mode]!.$1,
                    selected: controller.mode.value == mode,
                    onTap: () => controller.pickMode(mode),
                  ),
                ),
            ],
          ),
        SizedBox(height: context.gap(8)),
        if (controller.error.value case final message?)
          _Problem(message)
        else if (routes.isEmpty)
          const SizedBox(height: 72, child: Center(child: CircularProgressIndicator()))
        else
          for (final (i, route) in routes.indexed)
            _RouteTile(route: route, selected: i == chosen, onTap: () => controller.pickRoute(i)),
        if (controller.customOrigin.value == null)
          Text(
            AppTexts.changeOriginHint,
            style: Theme.of(context).textTheme.bodySmall?.copyWith(color: context.scheme.onSurfaceVariant),
          ),
      ],
    );
  });
}

class _RouteTile extends StatelessWidget {
  const _RouteTile({required this.route, required this.selected, required this.onTap});

  final OamRoute route;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    return ListTile(
      contentPadding: EdgeInsets.zero,
      onTap: onTap,
      selected: selected,
      title: Text(
        AppFormatter.duration(route.durationSeconds),
        style: text.titleLarge?.copyWith(color: selected ? context.scheme.primary : context.scheme.onSurface),
      ),
      subtitle: Text(
        selected
            ? AppFormatter.distance(route.distanceMeters)
            : '${AppFormatter.distance(route.distanceMeters)} · ${AppTexts.otherRoute}',
      ),
      trailing: selected ? Icon(IconsaxPlusBold.tick_circle, color: context.scheme.primary) : null,
    );
  }
}

/// Contenu qui défile, avec les boutons principaux toujours visibles en dessous.
class _Scroll extends StatelessWidget {
  const _Scroll({required this.children, this.footer});

  final List<Widget> children;
  final Widget? footer;

  @override
  Widget build(BuildContext context) {
    final gap = context.gap(16);
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Flexible(
          child: SingleChildScrollView(
            padding: EdgeInsets.fromLTRB(gap, context.gap(12), gap, context.gap(12)),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: children),
          ),
        ),
        if (footer != null) Padding(padding: EdgeInsets.fromLTRB(gap, 0, gap, gap), child: footer),
      ],
    );
  }
}

class _Header extends GetView<ExploreController> {
  const _Header({required this.title, this.subtitle});

  final String title;
  final String? subtitle;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const AppBackButton(),
        SizedBox(width: context.gap(4)),
        Expanded(
          child: Padding(
            padding: EdgeInsets.only(top: context.gap(8)),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(title, maxLines: 2, overflow: TextOverflow.ellipsis, style: text.titleLarge),
                if (subtitle case final line?)
                  Text(
                    line,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: text.bodyMedium?.copyWith(color: context.scheme.onSurfaceVariant),
                  ),
              ],
            ),
          ),
        ),
        IconButton(
          tooltip: AppTexts.close,
          icon: const Icon(IconsaxPlusLinear.close_circle),
          onPressed: controller.close,
        ),
      ],
    );
  }
}

class _Line extends StatelessWidget {
  const _Line({required this.icon, required this.text, required this.color});

  final IconData icon;
  final String text;
  final Color color;

  @override
  Widget build(BuildContext context) => Padding(
    padding: EdgeInsets.only(top: context.gap(8)),
    child: Row(
      children: [
        Icon(icon, size: 18, color: color),
        SizedBox(width: context.gap(8)),
        Expanded(
          child: Text(text, style: Theme.of(context).textTheme.bodyMedium?.copyWith(color: color)),
        ),
      ],
    ),
  );
}

class _Message extends StatelessWidget {
  const _Message({required this.title, required this.text});

  final String title;
  final String text;

  @override
  Widget build(BuildContext context) => Padding(
    padding: EdgeInsets.all(context.gap(24)),
    child: Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Text(title, style: Theme.of(context).textTheme.titleMedium),
        SizedBox(height: context.gap(4)),
        Text(
          text,
          textAlign: TextAlign.center,
          style: Theme.of(context).textTheme.bodyMedium?.copyWith(color: context.scheme.onSurfaceVariant),
        ),
      ],
    ),
  );
}

class _Problem extends GetView<ExploreController> {
  const _Problem(this.message);

  final String message;

  @override
  Widget build(BuildContext context) => Padding(
    padding: EdgeInsets.all(context.gap(16)),
    child: Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Text(message, textAlign: TextAlign.center),
        TextButton(onPressed: controller.retry, child: const Text(AppTexts.retry)),
      ],
    ),
  );
}
