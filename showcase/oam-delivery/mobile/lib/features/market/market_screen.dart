import 'package:flutter/material.dart';
import 'package:get/get.dart';
import 'package:iconsax_plus/iconsax_plus.dart';
import 'package:oam_delivery/common/go.dart';
import 'package:oam_delivery/common/widgets/app_page.dart';
import 'package:oam_delivery/common/widgets/basin.dart';
import 'package:oam_delivery/common/widgets/delivery_map.dart';
import 'package:oam_delivery/common/widgets/enamel.dart';
import 'package:oam_delivery/common/widgets/fields.dart';
import 'package:oam_delivery/common/widgets/states.dart';
import 'package:oam_delivery/common/widgets/tags.dart';
import 'package:oam_delivery/data/models/models.dart';
import 'package:oam_delivery/features/market/market_controller.dart';
import 'package:oam_delivery/features/market/shop_screen.dart';
import 'package:oam_delivery/features/places/address_sheet.dart';
import 'package:oam_delivery/utils/device/haptics.dart';
import 'package:oam_delivery/utils/format.dart';
import 'package:oam_delivery/utils/theme/design_tokens.dart';

/// Tout le marché : les commerces qui livrent là où on est.
class MarketScreen extends StatelessWidget {
  const MarketScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final market = MarketController.to;
    return Obx(
      () => AppPage(
        back: false,
        staleSince: market.shops.staleSince.value,
        header: const _Header(),
        body: market.asMap.value ? const _MarketMap() : const _MarketList(),
      ),
    );
  }
}

class _Header extends StatelessWidget {
  const _Header();

  @override
  Widget build(BuildContext context) {
    final market = MarketController.to;
    final ink = context.colors.onPlate;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Obx(() {
          final spot = market.spot.value;
          return Named(
            id: 'deliver-to',
            button: true,
            child: InkWell(
              borderRadius: BorderRadius.circular(Shape.control),
              onTap: () async {
                final next = await chooseSpot(context, title: 'Livrer où\u00a0?');
                if (next != null) market.deliverTo(next);
              },
              child: ConstrainedBox(
                constraints: const BoxConstraints(minHeight: 52),
                child: Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          Text(
                            spot == null ? 'Le marché' : 'Livrer à',
                            style: context.text.labelMedium?.copyWith(color: ink.withValues(alpha: 0.82)),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            spot?.place.label ?? 'Où vous livrer\u00a0?',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: context.sign(23, color: ink),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(width: 8),
                    Icon(IconsaxPlusLinear.arrow_down, color: ink),
                  ],
                ),
              ),
            ),
          );
        }),
        const SizedBox(height: 10),
        Row(
          children: [
            Expanded(child: _Search(market)),
            const SizedBox(width: 8),
            Obx(
              () => Named(
                id: 'toggle-map',
                button: true,
                child: IconButton(
                  tooltip: market.asMap.value ? 'Voir la liste' : 'Voir la carte',
                  onPressed: () {
                    Haptics.select();
                    market.asMap.toggle();
                  },
                  style: IconButton.styleFrom(
                    fixedSize: const Size(50, 50),
                    foregroundColor: ink,
                    backgroundColor: context.colors.plateDeep,
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Shape.control)),
                  ),
                  icon: Icon(market.asMap.value ? IconsaxPlusLinear.row_vertical : IconsaxPlusLinear.map_1),
                ),
              ),
            ),
          ],
        ),
      ],
    );
  }
}

class _Search extends StatefulWidget {
  const _Search(this.market);
  final MarketController market;
  @override
  State<_Search> createState() => _SearchState();
}

class _SearchState extends State<_Search> {
  late final _field = TextEditingController(text: widget.market.text.value);

  @override
  void dispose() {
    _field.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Semantics(
    identifier: 'market-search',
    label: 'Chercher un plat, un produit, un commerce',
    child: TextField(
      controller: _field,
      onChanged: (text) => widget.market.text.value = text,
      textInputAction: TextInputAction.search,
      style: context.text.bodyLarge,
      decoration: InputDecoration(
        hintText: 'Riz au gras, ciment, pain…',
        prefixIcon: const Icon(IconsaxPlusLinear.search_normal_1, size: 21),
        contentPadding: const EdgeInsets.symmetric(vertical: 13),
        suffixIcon: Obx(
          () => widget.market.text.value.isEmpty
              ? const SizedBox.shrink()
              : IconButton(
                  tooltip: 'Effacer la recherche',
                  icon: const Icon(IconsaxPlusLinear.close_circle, size: 20),
                  onPressed: () {
                    _field.clear();
                    widget.market.text.value = '';
                  },
                ),
        ),
      ),
    ),
  );
}

/// Les métiers du marché, chacun dans sa cuvette.
class _Kinds extends StatelessWidget {
  const _Kinds();

  @override
  Widget build(BuildContext context) {
    final market = MarketController.to;
    return SizedBox(
      height: 80 + MediaQuery.textScalerOf(context).scale(24),
      child: Obx(
        () => ListView(
          scrollDirection: Axis.horizontal,
          padding: const EdgeInsets.symmetric(horizontal: 10),
          children: [
            for (final kind in ShopKind.values)
              Named(
                id: 'kind-${kind.name}',
                button: true,
                selected: market.kind.value == kind,
                child: InkWell(
                  borderRadius: BorderRadius.circular(Shape.card),
                  onTap: () {
                    Haptics.select();
                    market.kind.value = market.kind.value == kind ? null : kind;
                  },
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(minWidth: 88),
                    child: Column(
                      children: [
                        const SizedBox(height: 2),
                        MotifBasin(
                          kind.motif,
                          size: 64,
                          dim: market.kind.value != null && market.kind.value != kind,
                        ),
                        const SizedBox(height: 5),
                        Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 6),
                          child: Text(
                            kind.plural,
                            style: context.text.labelMedium?.copyWith(
                              color: market.kind.value == kind
                                  ? context.scheme.primary
                                  : context.scheme.onSurface,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _MarketList extends StatelessWidget {
  const _MarketList();

  @override
  Widget build(BuildContext context) {
    final market = MarketController.to;
    return RefreshIndicator(
      onRefresh: market.shops.call,
      color: context.scheme.primary,
      child: Obx(() {
        final rows = market.shown;
        final loading = market.shops.value.value == null;
        return ListView(
          padding: const EdgeInsets.only(top: 16, bottom: 28),
          children: [
            const _Kinds(),
            Padding(
              padding: const EdgeInsets.fromLTRB(Shape.page, 14, Shape.page, 6),
              child: Row(
                children: [
                  Expanded(
                    child: Semantics(
                      header: true,
                      child: Text(
                        loading
                            ? 'Les étals'
                            : market.text.value.trim().isNotEmpty
                            ? plural(rows.length, 'réponse', 'réponses')
                            : (market.kind.value?.plural ?? 'Les étals'),
                        style: context.sign(20),
                      ),
                    ),
                  ),
                  Pill(
                    id: 'only-open',
                    label: 'Ouvert',
                    icon: IconsaxPlusLinear.clock_1,
                    selected: market.onlyOpen.value,
                    onTap: () {
                      Haptics.select();
                      market.onlyOpen.toggle();
                    },
                  ),
                ],
              ),
            ),
            LoadView(
              market.shops,
              builder: (all) => rows.isEmpty
                  ? EmptyState(
                      motif: 'milk',
                      title: 'Rien ici pour le moment',
                      text: market.onlyOpen.value && all.isNotEmpty
                          ? 'Tous ces commerces sont fermés à cette heure.'
                          : 'Essayez un autre mot, ou un autre étal.',
                    )
                  : Column(children: [for (final shop in rows) ShopRow(shop)]),
            ),
          ],
        );
      }),
    );
  }
}

/// Un commerce : sa cuvette, son nom peint, et ce qui décide.
class ShopRow extends StatelessWidget {
  const ShopRow(this.shop, {super.key});
  final ShopCard shop;

  @override
  Widget build(BuildContext context) {
    final soft = context.scheme.onSurfaceVariant;
    return Named(
      id: 'shop-${slug(shop.name)}',
      button: true,
      child: InkWell(
        onTap: () => go<void>(context, ShopScreen(shop: shop)),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: Shape.page, vertical: 11),
          child: Row(
            children: [
              MotifBasin(shop.motif, size: 84, dim: !shop.open),
              const SizedBox(width: 16),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(shop.name, style: context.sign(17.5)),
                    const SizedBox(height: 4),
                    Text(
                      shop.description ?? '${shop.kind.label}, ${shop.place.area}',
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: context.text.bodyMedium?.copyWith(color: soft, height: 1.3),
                    ),
                    const SizedBox(height: 6),
                    ShopFacts(shop),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Ouvert ou non, à quelle distance, et s'il vient jusqu'ici.
class ShopFacts extends StatelessWidget {
  const ShopFacts(this.shop, {super.key});
  final ShopCard shop;

  @override
  Widget build(BuildContext context) {
    final soft = context.scheme.onSurfaceVariant;
    Widget fact(IconData icon, String text, Color ink) => Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(icon, size: 16, color: ink),
        const SizedBox(width: 4),
        Flexible(
          child: Text(text, style: context.text.labelMedium?.copyWith(color: ink)),
        ),
      ],
    );
    return Wrap(
      spacing: 12,
      runSpacing: 4,
      crossAxisAlignment: WrapCrossAlignment.center,
      children: [
        fact(
          shop.open ? IconsaxPlusBold.tick_circle : IconsaxPlusLinear.clock_1,
          shop.openText,
          shop.open ? context.colors.leaf : context.colors.clay,
        ),
        if (shop.distanceMeters case final meters?) fact(IconsaxPlusLinear.location, distance(meters), soft),
        if (shop.delivers == false)
          fact(IconsaxPlusLinear.close_circle, 'Ne livre pas jusqu’à vous', context.scheme.error)
        else if (shop.open)
          fact(IconsaxPlusLinear.reserve, 'Prêt en ${minutes(shop.prepMinutes * 60)}', soft),
        if (shop.demo) const DemoTag(),
      ],
    );
  }
}

class _MarketMap extends StatefulWidget {
  const _MarketMap();
  @override
  State<_MarketMap> createState() => _MarketMapState();
}

class _MarketMapState extends State<_MarketMap> {
  String? _chosen;

  @override
  Widget build(BuildContext context) {
    final market = MarketController.to;
    return Padding(
      padding: const EdgeInsets.fromLTRB(8, 8, 8, 8),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(Shape.plate),
        child: Obx(() {
          final shops = market.shown;
          final home = market.spot.value?.place.point;
          final chosen = shops.where((shop) => shop.id == _chosen).firstOrNull;
          return Stack(
            children: [
              Positioned.fill(
                child: DeliveryMap(
                  label: 'Carte des commerces : ${plural(shops.length, 'commerce', 'commerces')}.',
                  center: home ?? MarketController.start,
                  marks: [
                    for (final shop in shops)
                      MapMark(
                        id: shop.id,
                        point: shop.place.point,
                        motif: shop.motif,
                        size: shop.id == _chosen ? 58 : 44,
                      ),
                    if (home != null) MapMark(id: 'home', point: home, motif: 'door', size: 40),
                  ],
                  fit: [for (final shop in shops) shop.place.point, ?home],
                  onMark: (id) {
                    if (id == 'home') return;
                    Haptics.select();
                    setState(() => _chosen = id);
                  },
                ),
              ),
              if (chosen != null)
                Positioned(
                  left: 8,
                  right: 8,
                  bottom: 34,
                  child: OnMap(
                    child: Material(
                      color: context.scheme.surfaceContainer,
                      borderRadius: BorderRadius.circular(Shape.card),
                      clipBehavior: Clip.antiAlias,
                      child: ShopRow(chosen),
                    ),
                  ),
                )
              else if (shops.isEmpty && market.shops.value.value != null)
                Positioned(
                  left: 8,
                  right: 8,
                  top: 8,
                  child: OnMap(
                    child: Panel(
                      child: Text('Aucun commerce ne correspond.', style: context.text.titleSmall),
                    ),
                  ),
                ),
            ],
          );
        }),
      ),
    );
  }
}
