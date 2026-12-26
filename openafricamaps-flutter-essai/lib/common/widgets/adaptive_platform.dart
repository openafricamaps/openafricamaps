// mobile-designer-v2 · adaptive_platform.dart
// Comportements natifs iOS / Android : transitions, bords à bords, contrôles et dialogues adaptatifs.
// Dépendances : iconsax_plus. Emplacement dans le kit : lib/common/widgets/. Analysé avec flutter analyze (Flutter 3.47) et testé.

import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:iconsax_plus/iconsax_plus.dart';

import 'package:openafricamaps_mobile/utils/device/haptics.dart';

/// iOS / macOS ? (basé sur le thème, donc testable avec `Theme(data: ThemeData(platform: ...))`)
extension PlatformContext on BuildContext {
  bool get isApple => switch (Theme.of(this).platform) {
        TargetPlatform.iOS || TargetPlatform.macOS => true,
        _ => false,
      };
}

/// 1. Transitions de page natives : retour prédictif Android, glisser-pour-revenir iOS.
ThemeData withNativeTransitions(ThemeData base) => base.copyWith(
      pageTransitionsTheme: const PageTransitionsTheme(builders: {
        TargetPlatform.android: PredictiveBackPageTransitionsBuilder(),
        TargetPlatform.iOS: CupertinoPageTransitionsBuilder(),
        TargetPlatform.macOS: CupertinoPageTransitionsBuilder(),
      }),
    );

/// 2. Bords à bords (Android 15+ l'impose) : le contenu passe sous les barres système, SafeArea fait le reste.
void setupEdgeToEdge() {
  SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge);
  SystemChrome.setSystemUIOverlayStyle(const SystemUiOverlayStyle(
    statusBarColor: Colors.transparent,
    systemNavigationBarColor: Colors.transparent,
    systemNavigationBarContrastEnforced: false,
  ));
}

/// 3. Contrôles qui prennent l'apparence native.
class NativeControls extends StatelessWidget {
  const NativeControls({super.key});

  @override
  Widget build(BuildContext context) => Column(children: [
        Switch.adaptive(value: true, onChanged: (_) => Haptics.light()),
        Slider.adaptive(value: 0.4, onChanged: (_) {}),
        Checkbox.adaptive(value: true, onChanged: (_) {}),
        const CircularProgressIndicator.adaptive(),
      ]);
}

/// 4. Dialogue : Material sur Android, Cupertino sur iOS. Primaire à droite sur iOS, action destructive en rouge.
Future<bool?> confirmDialog(BuildContext context, {required String title, required String message, required String confirm, bool destructive = false}) =>
    showAdaptiveDialog<bool>(
      context: context,
      builder: (ctx) {
        final apple = ctx.isApple;
        return AlertDialog.adaptive(
          title: Text(title),
          content: Text(message),
          actions: [
            apple
                ? CupertinoDialogAction(onPressed: () => Navigator.pop(ctx, false), child: const Text('Annuler'))
                : TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Annuler')),
            apple
                ? CupertinoDialogAction(isDestructiveAction: destructive, isDefaultAction: !destructive, onPressed: () => Navigator.pop(ctx, true), child: Text(confirm))
                : TextButton(
                    onPressed: () => Navigator.pop(ctx, true),
                    style: destructive ? TextButton.styleFrom(foregroundColor: Theme.of(ctx).colorScheme.error) : null,
                    child: Text(confirm)),
          ],
        );
      },
    );

/// 5. Sélecteur de date : roulette sur iOS, calendrier Material sur Android.
Future<DateTime?> pickDate(BuildContext context, {required DateTime initial}) async {
  if (!context.isApple) {
    return showDatePicker(context: context, initialDate: initial, firstDate: DateTime(1900), lastDate: DateTime(2100));
  }
  var picked = initial;
  final ok = await showCupertinoModalPopup<bool>(
    context: context,
    builder: (ctx) => Container(
      height: 300,
      color: Theme.of(ctx).colorScheme.surfaceContainerHigh, // couleur du thème, jamais une couleur système en dur
      child: SafeArea(
        top: false,
        child: Column(children: [
          Align(alignment: Alignment.centerRight, child: CupertinoButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('OK'))),
          Expanded(child: CupertinoDatePicker(mode: CupertinoDatePickerMode.date, initialDateTime: initial, onDateTimeChanged: (d) => picked = d)),
        ]),
      ),
    ),
  );
  return ok == true ? picked : null;
}

/// 6. En-tête : grand titre qui se replie (iOS « large title », Material 3 « large top app bar »).
Widget largeHeader(String title) => SliverAppBar.large(title: Text(title), pinned: true);

/// 7. Tirer pour rafraîchir : indicateur natif de chaque plateforme.
Widget refreshable({required Future<void> Function() onRefresh, required Widget child}) => RefreshIndicator.adaptive(onRefresh: onRefresh, child: child);

/// 8. Retour : TOUJOURS Iconsax `arrow_left_1`, identique sur iOS et Android (la règle maison prime sur le chevron système).
/// Un seul composant pour toute l'app : jamais `BackButton`, `Icons.arrow_back` ni `arrow_left` / `arrow_left_2`.
class AppBackButton extends StatelessWidget {
  const AppBackButton({super.key});

  @override
  Widget build(BuildContext context) => IconButton(
        tooltip: 'Retour',
        icon: const Icon(IconsaxPlusLinear.arrow_left_1),
        onPressed: () => Navigator.maybePop(context),
      );
}
