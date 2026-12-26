import 'package:flutter/material.dart';
import 'package:openafricamaps_mobile/common/widgets/loaders.dart';
import 'package:openafricamaps_mobile/utils/theme/design_tokens.dart';
import 'package:get/get.dart';

/// Chargement plein écran bloquant, RÉSERVÉ aux actions courtes qui doivent verrouiller l'interface
/// (paiement, suppression de compte). Pour un écran qui charge des données : `LoadingSwitcher` + skeleton.
class AppFullScreenLoader {
  AppFullScreenLoader._();

  static void openLoadingDialog(String text) {
    showDialog<void>(
      context: Get.overlayContext!,
      barrierDismissible: false,
      builder: (context) => PopScope(
        canPop: false,
        child: Material(
          color: Theme.of(context).colorScheme.surface,
          child: Center(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const BreathingCircle(),
                SizedBox(height: context.gap(24)),
                Text(text, style: Theme.of(context).textTheme.bodyMedium, textAlign: TextAlign.center),
              ],
            ),
          ),
        ),
      ),
    );
  }

  static void stopLoading() {
    Navigator.of(Get.overlayContext!).pop();
  }
}
