// mobile-designer-v2 · responsive.dart
// Classes de taille de fenêtre, navigation adaptative, liste + détail (pliables), grille.
// Dépendances : iconsax_plus. Emplacement dans le kit : lib/common/widgets/. Analysé avec flutter analyze (Flutter 3.47) et testé.

import 'dart:ui' show DisplayFeature, DisplayFeatureType;

import 'package:flutter/material.dart';
import 'package:iconsax_plus/iconsax_plus.dart';

/// Classes de taille de fenêtre Material 3 (largeur en dp). On raisonne en LARGEUR DE FENÊTRE,
/// jamais en « téléphone / tablette » : multi-fenêtre, pliables et iPad redimensionnable cassent ce raccourci.
enum WindowSize {
  compact,      // < 600   : téléphone en portrait
  medium,       // 600–839 : petite tablette, pliable ouvert, téléphone en paysage large
  expanded,     // 840–1199: tablette, paysage
  large,        // 1200–1599
  extraLarge;   // ≥ 1600

  static WindowSize fromWidth(double w) => w < 600
      ? compact
      : w < 840
          ? medium
          : w < 1200
              ? expanded
              : w < 1600
                  ? large
                  : extraLarge;

  bool get isCompact => this == compact;
  bool get atLeastExpanded => index >= expanded.index;
}

extension WindowSizeContext on BuildContext {
  WindowSize get windowSize => WindowSize.fromWidth(MediaQuery.sizeOf(this).width);
}

// ── 1. Navigation qui change de forme ────────────────────────────────────────

class AppDestination {
  const AppDestination(this.icon, this.selectedIcon, this.label);
  final IconData icon, selectedIcon;
  final String label;
}

const appDestinations = [
  AppDestination(IconsaxPlusLinear.home_2, IconsaxPlusBold.home_2, 'Accueil'),
  AppDestination(IconsaxPlusLinear.search_normal_1, IconsaxPlusBold.search_normal_1, 'Recherche'),
  AppDestination(IconsaxPlusLinear.bookmark, IconsaxPlusBold.bookmark, 'Favoris'),
  AppDestination(IconsaxPlusLinear.profile_circle, IconsaxPlusBold.profile_circle, 'Profil'),
];

/// compact → barre du bas · medium → rail d'icônes · expanded et + → rail étendu avec libellés.
class AdaptiveShell extends StatelessWidget {
  const AdaptiveShell({super.key, required this.index, required this.onSelect, required this.body, this.destinations = appDestinations});
  final int index;
  final ValueChanged<int> onSelect;
  final Widget body;
  final List<AppDestination> destinations;

  @override
  Widget build(BuildContext context) {
    final size = context.windowSize;
    if (size.isCompact) {
      return Scaffold(
        body: body,
        bottomNavigationBar: NavigationBar(
          selectedIndex: index,
          onDestinationSelected: onSelect,
          destinations: [for (final d in destinations) NavigationDestination(icon: Icon(d.icon), selectedIcon: Icon(d.selectedIcon), label: d.label)],
        ),
      );
    }
    return Scaffold(
      body: Row(children: [
        SafeArea(
          child: NavigationRail(
            selectedIndex: index,
            onDestinationSelected: onSelect,
            extended: size.atLeastExpanded,
            labelType: size.atLeastExpanded ? NavigationRailLabelType.none : NavigationRailLabelType.selected,
            destinations: [for (final d in destinations) NavigationRailDestination(icon: Icon(d.icon), selectedIcon: Icon(d.selectedIcon), label: Text(d.label))],
          ),
        ),
        const VerticalDivider(width: 1),
        Expanded(child: body),
      ]),
    );
  }
}

// ── 2. Contenu qui ne s'étire pas à l'infini ─────────────────────────────────

/// Formulaires, lecture, paramètres : colonne centrée de 640 dp max (au-delà, les lignes deviennent illisibles).
class ContentColumn extends StatelessWidget {
  const ContentColumn({super.key, required this.child, this.maxWidth = 640});
  final Widget child;
  final double maxWidth;

  @override
  Widget build(BuildContext context) =>
      Align(alignment: Alignment.topCenter, child: ConstrainedBox(constraints: BoxConstraints(maxWidth: maxWidth), child: child));
}

/// Grille : le nombre de colonnes suit la largeur (jamais « 2 colonnes » figées).
SliverGridDelegate adaptiveGrid({double minTile = 160}) =>
    SliverGridDelegateWithMaxCrossAxisExtent(maxCrossAxisExtent: minTile * 1.4, mainAxisSpacing: 16, crossAxisSpacing: 16, childAspectRatio: 0.78);

// ── 3. Liste + détail (deux volets), conscient des pliables ──────────────────

/// Deux volets dès « expanded » ; un seul en dessous. Si un pli / une charnière verticale coupe l'écran, on sépare dessus.
class ListDetail extends StatelessWidget {
  const ListDetail({super.key, required this.list, required this.detail, this.listWidth = 380});
  final Widget list;
  final Widget? detail; // null = rien de sélectionné
  final double listWidth;

  DisplayFeature? _vertical(BuildContext context) {
    for (final f in MediaQuery.displayFeaturesOf(context)) {
      if (f.type != DisplayFeatureType.cutout && f.bounds.height > f.bounds.width) return f;
    }
    return null;
  }

  @override
  Widget build(BuildContext context) {
    final fold = _vertical(context);
    final twoPane = context.windowSize.index >= WindowSize.medium.index && (fold != null || context.windowSize.atLeastExpanded);
    if (!twoPane) return detail ?? list; // téléphone : on navigue d'un volet à l'autre
    final empty = Center(child: Text('Sélectionne un élément', style: Theme.of(context).textTheme.bodyLarge));
    if (fold != null) {
      return Row(children: [
        SizedBox(width: fold.bounds.left, child: list),
        SizedBox(width: fold.bounds.width), // la charnière : on ne dessine rien dessus
        Expanded(child: detail ?? empty),
      ]);
    }
    return Row(children: [
      SizedBox(width: listWidth, child: list),
      const VerticalDivider(width: 1),
      Expanded(child: detail ?? empty),
    ]);
  }
}

// ── 4. Paysage téléphone : moins de chrome vertical ──────────────────────────

/// En paysage, la hauteur est rare : en-têtes compacts, pas de bandeau décoratif.
bool isShortLandscape(BuildContext context) {
  final s = MediaQuery.sizeOf(context);
  return s.width > s.height && s.height < 480;
}
