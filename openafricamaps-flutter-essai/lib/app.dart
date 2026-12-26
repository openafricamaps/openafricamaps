import 'package:flutter/material.dart';
import 'package:openafricamaps_mobile/bindings/general_bindings.dart';
import 'package:openafricamaps_mobile/features/settings/controllers/settings_controller.dart';
import 'package:openafricamaps_mobile/routes/app_pages.dart';
import 'package:openafricamaps_mobile/routes/app_routes.dart';
import 'package:openafricamaps_mobile/utils/constants/text_strings.dart';
import 'package:get/get.dart';

class App extends StatelessWidget {
  const App({super.key});

  @override
  Widget build(BuildContext context) {
    final settings = SettingsController.instance;
    // Obx : changer de thème dans les réglages reconstruit l'application avec les nouveaux thèmes.
    return Obx(
      () => GetMaterialApp(
        title: AppTexts.appName,
        initialBinding: GeneralBindings(),
        theme: settings.lightTheme,
        darkTheme: settings.darkTheme,
        themeMode: settings.themeMode,
        defaultTransition: Transition.native,
        initialRoute: AppRoutes.splash,
        getPages: AppPages.pages,
        debugShowCheckedModeBanner: false,
      ),
    );
  }
}
