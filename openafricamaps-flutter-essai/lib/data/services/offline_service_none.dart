import 'package:get/get.dart';
import 'package:openafricamaps/openafricamaps.dart';
import 'package:openafricamaps_mobile/data/repositories/maps_repository.dart';
import 'package:openafricamaps_mobile/features/explore/models/spot.dart';

class OfflineService extends GetxService {
  OfflineService(MapsRepository _);

  bool get supported => false;
  final RxList<OfflinePack> installed = <OfflinePack>[].obs;
  final RxnString downloading = RxnString();
  final RxDouble progress = 0.0.obs;
  final RxBool active = false.obs;

  Future<void> ready() async {}
  void setActive(bool _) {}
  Future<List<OfflinePack>> available() async => const [];
  Future<void> download(OfflinePack _) async {}
  Future<void> delete(OfflinePack _) async {}
  String? style(OamMapTheme _) => null;
  List<Spot>? search(String _, {String? category, GeoPoint? near}) => null;
}
