import 'package:flutter/foundation.dart';

/// Les adresses, données à la compilation : `--dart-define=API_URL=https://…`.
///
/// Sans rien, l'application vise la machine de développement : `localhost` dans
/// un navigateur, `10.0.2.2` depuis un émulateur Android.
abstract final class Config {
  static const _api = String.fromEnvironment('API_URL');
  static const _maps = String.fromEnvironment('OAM_URL');

  /// Clé publique d'OpenAfricaMaps, limitée à cette application. Vide en développement.
  static const mapsKey = String.fromEnvironment('OAM_KEY');

  static String get _host =>
      !kIsWeb && defaultTargetPlatform == TargetPlatform.android ? '10.0.2.2' : 'localhost';
  static String get apiUrl => _api.isEmpty ? 'http://$_host:4300' : _api;
  static String get mapsUrl => _maps.isEmpty ? 'http://$_host:3005/v1' : _maps;
}
