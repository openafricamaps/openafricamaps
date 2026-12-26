import 'package:get/get.dart';
import 'package:openafricamaps_mobile/features/explore/controllers/explore_controller.dart';
import 'package:openafricamaps_mobile/features/explore/screens/explore_screen.dart';
import 'package:openafricamaps_mobile/features/navigation/controllers/navigation_controller.dart';
import 'package:openafricamaps_mobile/features/navigation/models/trip.dart';
import 'package:openafricamaps_mobile/features/navigation/screens/navigation_screen.dart';
import 'package:openafricamaps_mobile/features/offline/screens/offline_screen.dart';
import 'package:openafricamaps_mobile/features/settings/screens/settings_screen.dart';
import 'package:openafricamaps_mobile/features/splash/controllers/splash_controller.dart';
import 'package:openafricamaps_mobile/features/splash/screens/splash_screen.dart';
import 'package:openafricamaps_mobile/routes/app_routes.dart';

/// Table des routes : chaque écran est lié à son contrôleur ici (une ligne par écran).
/// Nouvelle fonctionnalité = un dossier dans `lib/features/` + une entrée ici + une constante dans `AppRoutes`.
class AppPages {
  AppPages._();

  static final List<GetPage<dynamic>> pages = [
    GetPage(
      name: AppRoutes.splash,
      page: () => const SplashScreen(),
      binding: BindingsBuilder.put(() => SplashController()),
    ),
    GetPage(
      name: AppRoutes.explore,
      page: () => const ExploreScreen(),
      binding: BindingsBuilder.put(() => ExploreController(Get.find(), Get.find(), Get.find())),
    ),
    GetPage(
      name: AppRoutes.navigation,
      page: () => const NavigationScreen(),
      binding: BindingsBuilder.put(
        () => NavigationController(Get.find(), Get.find(), Get.find(), Get.find(), Get.arguments as Trip),
      ),
    ),
    GetPage(name: AppRoutes.offline, page: () => const OfflineScreen()),
    GetPage(name: AppRoutes.settings, page: () => const SettingsScreen()),
  ];
}
