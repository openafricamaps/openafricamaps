import 'package:flutter/material.dart';
import 'package:openafricamaps_mobile/utils/device/haptics.dart';
import 'package:openafricamaps_mobile/utils/theme/design_tokens.dart';
import 'package:get/get.dart';
import 'package:iconsax_plus/iconsax_plus.dart';

/// Messages courts à l'utilisateur. Sans ombre, couleurs lues dans le thème actif, une vibration discrète par intention.
class AppLoaders {
  AppLoaders._();

  static void hideSnackBar() => ScaffoldMessenger.of(Get.context!).hideCurrentSnackBar();

  /// Petit message neutre (ex. « Pas de connexion internet »).
  static void customToast({required String message}) {
    final context = Get.context;
    if (context == null) return;
    final scheme = Theme.of(context).colorScheme;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        elevation: 0,
        duration: const Duration(seconds: 3),
        backgroundColor: Colors.transparent,
        behavior: SnackBarBehavior.floating,
        content: Container(
          padding: EdgeInsets.all(context.gap(12)),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(context.shape.component),
            color: scheme.surfaceContainerHigh,
            border: Border.all(color: scheme.outlineVariant, width: context.shape.borderWidth),
          ),
          child: Center(child: Text(message, style: Theme.of(context).textTheme.labelLarge)),
        ),
      ),
    );
  }

  static void successSnackBar({required String title, String message = '', int duration = 3}) {
    Haptics.success();
    _show(title, message, IconsaxPlusLinear.tick_circle, (c) => c.colors.success, duration);
  }

  static void warningSnackBar({required String title, String message = ''}) {
    Haptics.light();
    _show(title, message, IconsaxPlusLinear.warning_2, (c) => c.colors.warning, 3);
  }

  static void errorSnackBar({required String title, String message = ''}) {
    Haptics.error();
    _show(title, message, IconsaxPlusLinear.close_circle, (c) => c.scheme.error, 3);
  }

  static void _show(String title, String message, IconData icon, Color Function(BuildContext) accent, int duration) {
    final context = Get.context;
    if (context == null) return;
    final scheme = Theme.of(context).colorScheme;
    Get.snackbar(
      title,
      message,
      isDismissible: true,
      colorText: scheme.onSurface,
      backgroundColor: scheme.surfaceContainerHigh,
      borderColor: scheme.outlineVariant,
      borderWidth: context.shape.borderWidth,
      borderRadius: context.shape.component,
      snackPosition: SnackPosition.BOTTOM,
      duration: Duration(seconds: duration),
      margin: EdgeInsets.all(context.gap(16)),
      boxShadows: const [],
      icon: Icon(icon, color: accent(context)),
    );
  }
}
