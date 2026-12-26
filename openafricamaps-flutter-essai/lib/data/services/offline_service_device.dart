import 'package:get/get.dart';
import 'package:openafricamaps/offline.dart';
import 'package:openafricamaps/openafricamaps.dart';
import 'package:openafricamaps_mobile/data/repositories/maps_repository.dart';
import 'package:openafricamaps_mobile/features/explore/models/spot.dart';
import 'package:openafricamaps_mobile/utils/constants/storage_keys.dart';
import 'package:openafricamaps_mobile/utils/constants/text_strings.dart';
import 'package:openafricamaps_mobile/utils/local_storage/storage_utility.dart';
import 'package:path_provider/path_provider.dart';

/// Les cartes téléchargées sur l'appareil : la carte et la recherche marchent alors sans réseau.
class OfflineService extends GetxService {
  OfflineService(this._maps);

  final MapsRepository _maps;
  List<OfflineArea> _areas = const [];

  bool get supported => true;
  final RxList<OfflinePack> installed = <OfflinePack>[].obs;

  /// Identifiant de la zone en cours de téléchargement, et son avancement de 0 à 1.
  final RxnString downloading = RxnString();
  final RxDouble progress = 0.0.obs;

  /// La carte affichée est celle de l'appareil, même s'il y a du réseau.
  final RxBool active = false.obs;

  Future<OfflineMaps> _open() async => OfflineMaps(_maps.client, await getApplicationDocumentsDirectory());

  Future<void> ready() async => _read(await _open());

  void _read(OfflineMaps maps) {
    for (final area in _areas) {
      area.close();
    }
    _areas = maps.installed();
    installed.assignAll(_areas.map((area) => area.pack));
    active.value = _areas.isNotEmpty && (AppLocalStorage().readData<bool>(StorageKeys.offlineMap) ?? false);
  }

  void setActive(bool value) {
    AppLocalStorage().saveData(StorageKeys.offlineMap, value);
    active.value = value && _areas.isNotEmpty;
  }

  Future<List<OfflinePack>> available() async => (await _maps.client.offlinePacks()).data;

  Future<void> download(OfflinePack pack) async {
    if (downloading.value != null) return;
    downloading.value = pack.id;
    progress.value = 0;
    try {
      final maps = await _open();
      await maps.download(pack, lang: MapsRepository.lang, onProgress: (done) => progress.value = done);
      _read(maps);
    } finally {
      downloading.value = null;
    }
  }

  Future<void> delete(OfflinePack pack) async {
    for (final area in _areas) {
      area.close();
    }
    final maps = await _open();
    await maps.delete(pack.id);
    _read(maps);
  }

  String? style(OamMapTheme theme) => active.value ? _areas.firstOrNull?.style(theme) : null;

  /// Nul quand aucune zone n'est sur l'appareil.
  List<Spot>? search(String text, {String? category, GeoPoint? near}) {
    if (_areas.isEmpty) return null;
    final area = _areas.firstWhereOrNull((area) => near != null && area.contains(near)) ?? _areas.first;
    final found = category == null
        ? area.search(text, near: near)
        : area.nearby(near ?? area.pack.bounds.center, category: category, radiusMeters: 5000);
    return [
      for (final result in found)
        Spot(
          id: result.id,
          title: result.name,
          subtitle: [
            if (result.kind == 'place') ?AppTexts.categories[result.category],
            ?result.area,
          ].join(' · '),
          point: result.point,
        ),
    ];
  }
}
