import 'package:flutter/foundation.dart';

/// Adresse du service de cartes au premier lancement, donnée par `--dart-define=OAM_URL=https://…`.
/// Elle se change ensuite dans les réglages de l'application.
class ApiConstants {
  ApiConstants._();

  static const String _url = String.fromEnvironment('OAM_URL');
  static const String apiKey = String.fromEnvironment('OAM_KEY');

  /// Sans réglage : le service lancé sur l'ordinateur. `10.0.2.2` est l'ordinateur vu depuis un émulateur Android.
  static String get mapsUrl {
    if (_url.isNotEmpty) return _url;
    final emulator = !kIsWeb && defaultTargetPlatform == TargetPlatform.android;
    return emulator ? 'http://10.0.2.2:3005' : 'http://localhost:3005';
  }
}
