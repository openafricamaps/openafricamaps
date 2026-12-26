import 'dart:async';

import 'package:flutter/widgets.dart';
import 'package:geolocator/geolocator.dart' show Geolocator;
import 'package:get/get.dart';
import 'package:http/http.dart' show ClientException;
import 'package:openafricamaps/openafricamaps.dart';
import 'package:openafricamaps_mobile/data/repositories/maps_repository.dart';
import 'package:openafricamaps_mobile/data/services/location_service.dart';
import 'package:openafricamaps_mobile/data/services/offline_service.dart';
import 'package:openafricamaps_mobile/features/explore/models/spot.dart';
import 'package:openafricamaps_mobile/features/navigation/models/trip.dart';
import 'package:openafricamaps_mobile/routes/app_routes.dart';
import 'package:openafricamaps_mobile/utils/constants/text_strings.dart';
import 'package:openafricamaps_mobile/utils/device/haptics.dart';
import 'package:openafricamaps_mobile/utils/popups/loaders.dart';

/// Ce que montre le panneau posé sur la carte.
enum ExplorePanel { none, results, spot, trip }

class ExploreController extends GetxController {
  ExploreController(this._maps, this._location, this.offline);

  /// Au-delà, en mètres, un résultat n'est plus « dans le coin ».
  static const double _nearby = 30000;

  static const GeoPoint start = GeoPoint(12.6392, -8.0028);

  final MapsRepository _maps;
  final LocationService _location;
  final OfflineService offline;

  OamClient get client => _maps.client;

  final Rx<ExplorePanel> panel = ExplorePanel.none.obs;
  final RxBool loading = false.obs;
  final RxnString error = RxnString();

  final TextEditingController search = TextEditingController();
  final RxString query = ''.obs;
  final RxnString category = RxnString();
  final RxList<Spot> results = <Spot>[].obs;
  final Rxn<Spot> selected = Rxn<Spot>();

  final Rxn<GeoPoint> position = Rxn<GeoPoint>();
  final RxBool locating = false.obs;

  /// Départ choisi à la main ; sinon la position, sinon le centre de Bamako.
  final Rxn<Spot> customOrigin = Rxn<Spot>();
  final RxList<TransportMode> modes = [TransportMode.driving].obs;
  final Rx<TransportMode> mode = TransportMode.driving.obs;
  final RxList<OamRoute> routes = <OamRoute>[].obs;
  final RxInt routeIndex = 0.obs;
  final RxList<Isochrone> reachable = <Isochrone>[].obs;

  /// Place prise par le panneau, pour cadrer la carte à côté.
  EdgeInsets Function() mapPadding = () => const EdgeInsets.all(48);

  OamMapController? _map;
  Timer? _typing;

  /// Augmente à chaque demande : une réponse en retard ne remplace pas la dernière.
  int _request = 0;

  Spot get origin =>
      customOrigin.value ??
      switch (position.value) {
        final point? => Spot(id: 'position', title: AppTexts.myPosition, point: point),
        null => const Spot(id: 'centre', title: AppTexts.cityCenter, point: start),
      };

  @override
  void onReady() {
    super.onReady();
    _loadModes();
  }

  @override
  void onClose() {
    _typing?.cancel();
    search.dispose();
    super.onClose();
  }

  /// Seuls les modes que le service sait calculer sont proposés.
  Future<void> _loadModes() async {
    try {
      final available = (await client.capabilities()).data.modes;
      if (available != null && available.isNotEmpty) modes.assignAll(available);
      if (!modes.contains(mode.value)) mode.value = modes.first;
    } on Exception {
      // La voiture reste proposée : l'erreur sera dite au premier trajet demandé.
    }
  }

  void onMapReady(OamMapController map) => _map = map;

  // ── Recherche ─────────────────────────────────────────────────────────────

  void onQuery(String text) {
    query.value = text.trim();
    category.value = null;
    _typing?.cancel();
    if (query.value.length < 2) {
      if (panel.value == ExplorePanel.results) close();
      return;
    }
    _typing = Timer(const Duration(milliseconds: 300), runSearch);
  }

  Future<void> runSearch() => _load(ExplorePanel.results, () async {
    final near = await _mapCenter();
    if (!offline.active.value) {
      try {
        return await _searchOnline(near);
      } on Exception catch (error) {
        if (error is! ClientException && error is! TimeoutException) rethrow;
        // Sans réseau, la zone téléchargée répond si elle existe.
        if (offline.installed.isEmpty) rethrow;
      }
    }
    final found = offline.search(query.value, category: category.value, near: near) ?? const <Spot>[];
    return () => results.assignAll(found);
  }, then: _fitResults);

  Future<VoidCallback> _searchOnline(GeoPoint near) async {
    final slug = category.value;
    if (slug != null) {
      final places = await client.places(category: slug, near: near, limit: 20);
      return () => results.assignAll(places.data.map(Spot.place));
    }
    final found = (await client.search(query.value, near: near, limit: 12)).data;
    // Un lieu revient souvent une seconde fois comme adresse, avec moins de détails.
    final names = {for (final place in found.places) place.name.toLowerCase()};
    final others = found.addresses.where((address) => !names.contains(address.name.toLowerCase()));
    return () => results.assignAll([...found.places.map(Spot.place), ...others.map(Spot.address).nonNulls]);
  }

  void pickCategory(String slug) {
    Haptics.select();
    if (category.value == slug) return close();
    _typing?.cancel();
    search.clear();
    query.value = '';
    category.value = slug;
    runSearch();
  }

  // ── Lieu ──────────────────────────────────────────────────────────────────

  void select(Spot spot) {
    _request++;
    loading.value = false;
    error.value = null;
    reachable.clear();
    routes.clear();
    selected.value = spot;
    panel.value = ExplorePanel.spot;
    _map?.moveTo(spot.point, zoom: 16);
  }

  /// Appui long : quel est cet endroit ?
  Future<void> describe(GeoPoint point) async {
    Haptics.light();
    select(Spot(id: 'point', title: AppTexts.pointOnMap, point: point));
    await _load(ExplorePanel.spot, () async {
      final here = (await client.reverse(point, withStreet: true, lang: MapsRepository.lang)).data;
      return () => selected.value = Spot(
        id: 'point',
        title: here.humanAddress,
        subtitle: here.plusCode.global,
        point: point,
      );
    });
  }

  /// Zones que l'on peut rejoindre en 10 et 20 minutes depuis le lieu ouvert.
  Future<void> toggleReachable() async {
    if (reachable.isNotEmpty) return reachable.clear();
    final spot = selected.value;
    if (spot == null) return;
    await _load(ExplorePanel.spot, () async {
      final zones = (await client.isochrone(spot.point, minutes: [10, 20], mode: mode.value)).data;
      return () => reachable.assignAll(zones);
    }, then: () => _fit([for (final zone in reachable) ...zone.rings.expand((ring) => ring)]));
  }

  // ── Trajet ────────────────────────────────────────────────────────────────

  void leaveFromSelected() {
    customOrigin.value = selected.value;
    AppLoaders.customToast(message: '${AppTexts.from} : ${origin.title}');
    close();
  }

  Future<void> openTrip() => _load(ExplorePanel.trip, () async {
    reachable.clear();
    final to = selected.value!.point;
    final found = await client.directions(from: origin.point, to: to, mode: mode.value, alternatives: true);
    if (found.data.routes.isEmpty) throw const OamApiException('NO_ROUTE_FOUND', '', status: 404);
    return () {
      routeIndex.value = 0;
      routes.assignAll(found.data.routes);
    };
  }, then: () => _fit(routes.expand((route) => route.points)));

  void pickMode(TransportMode next) {
    if (next == mode.value) return;
    Haptics.select();
    mode.value = next;
    openTrip();
  }

  void pickRoute(int index) {
    Haptics.select();
    routeIndex.value = index;
  }

  void startTrip({required bool simulated}) {
    final to = selected.value;
    if (to == null) return;
    Get.toNamed<void>(
      AppRoutes.navigation,
      arguments: Trip(
        origin: origin.point,
        destination: to.point,
        destinationName: to.title,
        mode: mode.value,
        simulated: simulated,
      ),
    );
  }

  // ── Carte ─────────────────────────────────────────────────────────────────

  Future<void> locate() async {
    if (locating.value) return;
    locating.value = true;
    try {
      final fix = await _location.current();
      if (isClosed) return;
      position.value = fix.point;
      customOrigin.value = null;
      _map?.moveTo(fix.point, zoom: 16);
    } on LocationFailure catch (failure) {
      AppLoaders.warningSnackBar(title: failure.message);
    } finally {
      locating.value = false;
    }
  }

  /// Un pas en arrière : trajet → lieu → liste → carte seule.
  void back() {
    _request++;
    loading.value = false;
    error.value = null;
    if (panel.value == ExplorePanel.trip) {
      routes.clear();
      panel.value = ExplorePanel.spot;
    } else if (panel.value == ExplorePanel.spot && results.isNotEmpty) {
      reachable.clear();
      selected.value = null;
      panel.value = ExplorePanel.results;
    } else {
      close();
    }
  }

  void close() {
    _request++;
    _typing?.cancel();
    search.clear();
    query.value = '';
    category.value = null;
    loading.value = false;
    error.value = null;
    results.clear();
    routes.clear();
    reachable.clear();
    selected.value = null;
    panel.value = ExplorePanel.none;
  }

  void retry() {
    switch (panel.value) {
      case ExplorePanel.results:
        runSearch();
      case ExplorePanel.trip:
        openTrip();
      case ExplorePanel.spot:
        if (selected.value?.id == 'point') describe(selected.value!.point);
      case ExplorePanel.none:
    }
  }

  /// [fetch] interroge le service et rend l'action qui affiche sa réponse.
  Future<void> _load(ExplorePanel target, Future<VoidCallback> Function() fetch, {VoidCallback? then}) async {
    final request = ++_request;
    panel.value = target;
    loading.value = true;
    error.value = null;
    try {
      final show = await fetch();
      if (request != _request || isClosed) return;
      show();
      loading.value = false;
      then?.call();
    } on Exception catch (failure) {
      if (request != _request || isClosed) return;
      if (target == ExplorePanel.results) results.clear();
      if (target == ExplorePanel.trip) routes.clear();
      loading.value = false;
      error.value = MapsRepository.explain(failure);
    }
  }

  Future<GeoPoint> _mapCenter() async {
    final bounds = await _map?.visibleBounds();
    if (bounds == null) return position.value ?? start;
    return GeoPoint((bounds.north + bounds.south) / 2, (bounds.east + bounds.west) / 2);
  }

  /// Cadre le premier résultat et ses voisins : un homonyme à l'autre bout du pays reste dans la liste,
  /// mais ne fait pas reculer la carte.
  void _fitResults() {
    if (results.isEmpty) return;
    final best = results.first.point;
    bool near(GeoPoint point) =>
        Geolocator.distanceBetween(best.latitude, best.longitude, point.latitude, point.longitude) <= _nearby;
    _fit(results.map((spot) => spot.point).where(near));
  }

  void _fit(Iterable<GeoPoint> points) => _map?.fit(points, padding: mapPadding());
}
