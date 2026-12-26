import 'package:flutter/material.dart';
import 'package:openafricamaps_mobile/common/widgets/adaptive_platform.dart';
import 'package:openafricamaps_mobile/common/widgets/responsive.dart';
import 'package:openafricamaps_mobile/data/repositories/maps_repository.dart';
import 'package:openafricamaps_mobile/data/services/offline_service.dart';
import 'package:openafricamaps_mobile/features/settings/controllers/settings_controller.dart';
import 'package:openafricamaps_mobile/features/settings/widgets/service_dialog.dart';
import 'package:openafricamaps_mobile/routes/app_routes.dart';
import 'package:openafricamaps_mobile/utils/constants/enums.dart';
import 'package:openafricamaps_mobile/utils/constants/text_strings.dart';
import 'package:openafricamaps_mobile/utils/theme/design_tokens.dart';
import 'package:get/get.dart';
import 'package:iconsax_plus/iconsax_plus.dart';

/// Thème, vibrations, voix, et le service de cartes utilisé.
class SettingsScreen extends StatelessWidget {
  const SettingsScreen({super.key});

  String _label(AppThemeChoice c) => switch (c) {
        AppThemeChoice.system => AppTexts.themeSystem,
        AppThemeChoice.clair => AppTexts.themeLight,
        AppThemeChoice.sombre => AppTexts.themeDark,
        AppThemeChoice.black => AppTexts.themeBlack,
      };

  @override
  Widget build(BuildContext context) {
    final controller = SettingsController.instance;
    final scheme = context.scheme;
    final text = Theme.of(context).textTheme;
    return Scaffold(
      appBar: AppBar(leading: const AppBackButton(), title: const Text(AppTexts.settingsTitle)),
      body: ContentColumn(
        child: ListView(
          padding: EdgeInsets.symmetric(vertical: context.gap(8)),
          children: [
            Padding(
              padding: EdgeInsets.fromLTRB(context.gap(16), context.gap(8), context.gap(16), context.gap(4)),
              child: Text(AppTexts.themeSection, style: text.titleSmall?.copyWith(color: scheme.onSurfaceVariant)),
            ),
            Obx(
              () => Column(
                children: [
                  for (final choice in AppThemeChoice.values)
                    ListTile(
                      title: Text(_label(choice)),
                      trailing: controller.themeChoice.value == choice ? Icon(IconsaxPlusBold.tick_circle, color: scheme.primary) : null,
                      onTap: () => controller.setTheme(choice),
                    ),
                ],
              ),
            ),
            const Divider(),
            Obx(
              () => SwitchListTile.adaptive(
                title: const Text(AppTexts.hapticsLabel),
                secondary: const Icon(IconsaxPlusLinear.mobile),
                value: controller.hapticsEnabled.value,
                onChanged: controller.setHaptics,
              ),
            ),
            Obx(
              () => SwitchListTile.adaptive(
                title: const Text(AppTexts.voiceLabel),
                secondary: const Icon(IconsaxPlusLinear.volume_high),
                value: controller.voiceEnabled.value,
                onChanged: controller.setVoice,
              ),
            ),
            const Divider(),
            if (Get.find<OfflineService>().supported)
              ListTile(
                leading: const Icon(IconsaxPlusLinear.document_download),
                title: const Text(AppTexts.offlineTitle),
                subtitle: const Text(AppTexts.offlineSubtitle),
                trailing: const Icon(IconsaxPlusLinear.arrow_right_3),
                onTap: () => Get.toNamed<void>(AppRoutes.offline),
              ),
            ListTile(
              leading: const Icon(IconsaxPlusLinear.global),
              title: const Text(AppTexts.serviceSection),
              subtitle: Text(Get.find<MapsRepository>().address),
              trailing: const Icon(IconsaxPlusLinear.edit_2),
              onTap: () => showDialog<void>(context: context, builder: (_) => const ServiceDialog()),
            ),
          ],
        ),
      ),
    );
  }
}
