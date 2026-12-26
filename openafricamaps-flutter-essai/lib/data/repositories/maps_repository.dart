import 'dart:async';

import 'package:http/http.dart' show ClientException;
import 'package:openafricamaps/openafricamaps.dart';
import 'package:openafricamaps_mobile/utils/constants/api_constants.dart';
import 'package:openafricamaps_mobile/utils/constants/storage_keys.dart';
import 'package:openafricamaps_mobile/utils/constants/text_strings.dart';
import 'package:openafricamaps_mobile/utils/local_storage/storage_utility.dart';

/// Le service de cartes, et la traduction de ses erreurs en phrases simples.
class MapsRepository {
  MapsRepository(this._client, {OamClient Function(String address) open = _open}) : _openClient = open;

  /// Le service choisi dans les réglages, sinon celui prévu à la compilation.
  factory MapsRepository.saved() => MapsRepository(
    _open(AppLocalStorage().readData<String>(StorageKeys.serviceAddress) ?? ApiConstants.mapsUrl),
  );

  static OamClient _open(String address) => OamClient(baseUrl: address, apiKey: ApiConstants.apiKey);

  final OamClient Function(String address) _openClient;
  OamClient _client;

  OamClient get client => _client;

  String get address => _client.baseUrl.replaceFirst(RegExp(r'/v1$'), '');

  /// Change de service, seulement si le nouveau répond. Une adresse vide remet celle du départ.
  Future<void> connect(String input) async {
    final typed = input.trim();
    final address = typed.isEmpty
        ? ApiConstants.mapsUrl
        : typed.contains('://')
        ? typed
        : 'http://$typed';
    final candidate = _openClient(address);
    await candidate.health().timeout(const Duration(seconds: 8));
    _client = candidate;
    await (typed.isEmpty
        ? AppLocalStorage().removeData(StorageKeys.serviceAddress)
        : AppLocalStorage().saveData(StorageKeys.serviceAddress, address));
  }

  static const String lang = 'fr';

  static String explain(Object error) => switch (error) {
    ClientException() || TimeoutException() => AppTexts.errorNetwork,
    OamApiException(code: 'NO_ROUTE_FOUND') => AppTexts.errorNoRoute,
    OamApiException(code: 'LOCATION_NOT_COVERED' || 'COUNTRY_NOT_ENABLED') => AppTexts.errorOutside,
    OamApiException(code: 'FEATURE_DISABLED') => AppTexts.errorUnavailable,
    OamApiException(status: 429) => AppTexts.errorBusy,
    OamApiException(status: >= 500) => AppTexts.errorNetwork,
    NavigationException(code: NavigationErrorCode.invalidRoute) => AppTexts.errorNoRoute,
    _ => AppTexts.errorUnknown,
  };
}
