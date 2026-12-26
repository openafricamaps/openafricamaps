import 'package:get/get.dart';
import 'package:openafricamaps_mobile/routes/app_routes.dart';

/// Montre le logo un instant, puis la carte : l'app n'a pas de compte.
class SplashController extends GetxController {
  @override
  void onReady() {
    super.onReady();
    Future<void>.delayed(const Duration(milliseconds: 700), () => Get.offAllNamed(AppRoutes.explore));
  }
}
