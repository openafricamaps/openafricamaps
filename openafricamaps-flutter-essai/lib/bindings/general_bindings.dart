import 'package:get/get.dart';
import 'package:openafricamaps_mobile/data/repositories/maps_repository.dart';
import 'package:openafricamaps_mobile/data/services/location_service.dart';
import 'package:openafricamaps_mobile/data/services/offline_service.dart';
import 'package:openafricamaps_mobile/data/services/screen_service.dart';
import 'package:openafricamaps_mobile/data/services/voice_service.dart';
import 'package:openafricamaps_mobile/utils/helpers/network_manager.dart';

/// Dépendances globales, créées une fois au démarrage.
/// Les contrôleurs d'une fonctionnalité sont liés à SA route dans `routes/app_pages.dart`, pas ici.
class GeneralBindings extends Bindings {
  @override
  void dependencies() {
    Get.put(NetworkManager(), permanent: true);
    Get.put(MapsRepository.saved(), permanent: true);
    Get.put(OfflineService(Get.find()), permanent: true).ready();
    Get.put(LocationService(), permanent: true);
    Get.put(VoiceService(), permanent: true);
    Get.put(ScreenService(), permanent: true);
  }
}
