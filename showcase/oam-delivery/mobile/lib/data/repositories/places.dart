import 'dart:async';

import 'package:get/get.dart';
import 'package:http/http.dart' as http;
import 'package:oam_delivery/data/models/models.dart';
import 'package:oam_delivery/data/services/api.dart';
import 'package:oam_delivery/utils/format.dart';
import 'package:openafricamaps/openafricamaps.dart' hide Place;

typedef Found = ({String id, String name, String detail, GeoPoint point});

/// Les lieux, par le SDK d'OpenAfricaMaps : le chercher, et le nommer.
class PlacesRepository extends GetxService {
  PlacesRepository(this.oam);
  static PlacesRepository get to => Get.find();

  final OamClient oam;

  /// Au-delà, un quartier du même nom est dans une autre ville.
  static const _reachMeters = 40000;

  /// `autocomplete` rend quatre « Missira » sans dire de quelle ville : seuls
  /// ceux d'ici restent. `search` prend la suite pour ce qu'il ne connaît pas.
  Future<List<Found>> find(String text, GeoPoint near) => _ask(() async {
    final answer = await oam.autocomplete(text, country: 'ML', lang: 'fr', near: near, limit: 10);
    final close = [
      for (final (index, found) in answer.data.indexed)
        if (found.location case final point? when metersBetween(near, point) < _reachMeters)
          (
            id: found.id ?? '$index',
            name: found.name,
            detail:
                found.address?.suburb ?? found.address?.city ?? (found.type == 'locality' ? 'Quartier' : ''),
            point: point,
          ),
    ];
    if (close.isNotEmpty) return close.take(6).toList();
    final more = await oam.search(text, country: 'ML', near: near, radiusMeters: _reachMeters, limit: 6);
    return [
      for (final place in more.data.places)
        (id: place.id, name: place.name, detail: place.category?.name ?? '', point: place.location),
    ];
  });

  /// « Où est ce point ? » : le quartier, un repère, un Plus Code.
  Future<Place> describe(GeoPoint point, {String? name}) => _ask(() async {
    final ReverseGeocodeResult at;
    try {
      at = (await oam.reverse(point, lang: 'fr')).data;
    } on OamApiException catch (error) {
      if (error.status != 404) rethrow;
      throw const ApiException(422, 'OUT_OF_AREA', 'Ce point est hors de la carte. Choisissez-en un autre.');
    }
    final area = at.locality?.name ?? at.breadcrumb.lastOrNull?.name ?? at.country.name;
    final landmark = at.landmark == null ? null : at.humanAddress.split(', ').first;
    final label = name ?? area;
    return Place(
      point: point,
      label: label,
      area: area,
      // Le service donne souvent le lieu choisi pour son propre repère.
      landmark: name != null && (landmark?.contains(name) ?? false) ? null : landmark,
      plusCode: at.plusCode.local,
    );
  });

  /// Les pannes du SDK, dites comme celles de l'API.
  Future<T> _ask<T>(Future<T> Function() call) async {
    try {
      return await call();
    } on OamApiException catch (error) {
      throw ApiException(
        error.status,
        error.code,
        'La carte d’OpenAfricaMaps ne répond pas. Réessayez dans un instant.',
      );
    } on TimeoutException {
      throw const OfflineException();
    } on http.ClientException {
      throw const OfflineException();
    }
  }
}
