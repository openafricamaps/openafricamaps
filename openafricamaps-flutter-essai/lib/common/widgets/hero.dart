// mobile-designer-v2 · hero.dart
// Hero avec coins qui morphent (aller et retour), AfterHero, exemple liste vers détail.
// Dépendances : aucune. Emplacement dans le kit : lib/common/widgets/. Analysé avec flutter analyze (Flutter 3.47) et testé.

import 'package:flutter/material.dart';

/// Hero « maison » : le visuel vole de la liste vers le détail ET ses coins s'adaptent
/// (rayon de la carte → rayon de la page de détail), dans les deux sens.
class AppHero extends StatelessWidget {
  const AppHero({
    super.key,
    required this.tag,
    required this.child,
    this.listRadius = 16,   // rayon du visuel dans la liste
    this.detailRadius = 0,  // rayon du visuel sur la page de détail (0 = plein bord)
  });

  final Object tag;
  final Widget child;
  final double listRadius, detailRadius;

  @override
  Widget build(BuildContext context) => Hero(
        tag: tag,
        // Dans le flight, l'animation va TOUJOURS de 0 à 1 (aller et retour) : on inverse les rayons au retour.
        flightShuttleBuilder: (flightContext, animation, direction, fromContext, toContext) {
          final push = direction == HeroFlightDirection.push;
          final radius = Tween(
            begin: push ? listRadius : detailRadius,
            end: push ? detailRadius : listRadius,
          ).animate(CurvedAnimation(parent: animation, curve: Curves.easeInOut));
          return AnimatedBuilder(
            animation: radius,
            builder: (_, child) => ClipRRect(borderRadius: BorderRadius.circular(radius.value), child: child),
            child: (toContext.widget as Hero).child,
          );
        },
        child: child,
      );
}

/// Route de détail. On garde `MaterialPageRoute` : il apporte le geste « retour » natif (glisser depuis le bord sur iOS,
/// retour prédictif sur Android). `PageRouteBuilder` les désactive : à réserver aux écrans modaux.
/// La durée suit la transition de la plateforme (réglable dans `ThemeData.pageTransitionsTheme`).
Route<T> heroRoute<T>(Widget page) => MaterialPageRoute<T>(builder: (_) => page);
/// Le contenu de la page de détail apparaît une fois que le Hero a « atterri » (2e moitié de la transition).
class AfterHero extends StatelessWidget {
  const AfterHero({super.key, required this.child});
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final route = ModalRoute.of(context)?.animation;
    if (route == null || MediaQuery.disableAnimationsOf(context)) return child;
    final curve = CurvedAnimation(parent: route, curve: const Interval(0.5, 1, curve: Curves.easeOutCubic));
    return FadeTransition(
      opacity: curve,
      child: SlideTransition(position: Tween(begin: const Offset(0, 0.04), end: Offset.zero).animate(curve), child: child),
    );
  }
}

// ── Exemple : liste → détail ─────────────────────────────────────────────────

class ProductTile extends StatelessWidget {
  const ProductTile({super.key, required this.id, required this.image, required this.title});
  final int id;
  final Widget image;
  final String title;

  @override
  Widget build(BuildContext context) => InkWell(
        onTap: () => Navigator.of(context).push(heroRoute(ProductDetail(id: id, image: image, title: title))),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          AppHero(tag: 'product-$id', listRadius: 16, detailRadius: 0, child: AspectRatio(aspectRatio: 1, child: image)),
          const SizedBox(height: 8),
          Text(title, style: Theme.of(context).textTheme.titleMedium),
        ]),
      );
}

class ProductDetail extends StatelessWidget {
  const ProductDetail({super.key, required this.id, required this.image, required this.title});
  final int id;
  final Widget image;
  final String title;

  @override
  Widget build(BuildContext context) => Scaffold(
        body: ListView(padding: EdgeInsets.zero, children: [
          AppHero(tag: 'product-$id', listRadius: 16, detailRadius: 0, child: AspectRatio(aspectRatio: 1, child: image)),
          AfterHero(
            child: Padding(
              padding: const EdgeInsets.all(24),
              // Un texte dans un Hero doit être enveloppé dans un Material, sinon il flotte avec un soulignement jaune.
              child: Text(title, style: Theme.of(context).textTheme.headlineSmall),
            ),
          ),
        ]),
      );
}
