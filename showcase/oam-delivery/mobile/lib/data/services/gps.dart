import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:geolocator/geolocator.dart' as geo;
import 'package:get/get.dart';
import 'package:openafricamaps/openafricamaps.dart' show GeoPoint;

/// Un point mesuré, ou joué par la simulation.
typedef Fix = ({GeoPoint point, double? heading, double? speed, double? accuracy, DateTime at});

/// Pourquoi la position manque, avec ce que la personne peut y faire.
class GpsException implements Exception {
  const GpsException(this.message, {this.settings = false});
  final String message;

  /// Seuls les réglages du téléphone peuvent débloquer.
  final bool settings;
  @override
  String toString() => message;
}

class Gps extends GetxService {
  static Gps get to => Get.find();
  final last = Rxn<Fix>();

  Future<void> allow() async {
    if (!await geo.Geolocator.isLocationServiceEnabled()) {
      throw const GpsException('La localisation du téléphone est éteinte.', settings: true);
    }
    var answer = await geo.Geolocator.checkPermission();
    if (answer == geo.LocationPermission.denied) answer = await geo.Geolocator.requestPermission();
    if (answer == geo.LocationPermission.deniedForever) {
      throw const GpsException('L’application n’a pas le droit de lire votre position.', settings: true);
    }
    if (answer == geo.LocationPermission.denied || answer == geo.LocationPermission.unableToDetermine) {
      throw const GpsException('Sans votre position, choisissez un point sur la carte.');
    }
  }

  /// Depuis Android 13, la notification du suivi demande un accord. Un refus ne coupe pas le suivi.
  Future<void> allowNotice() async {
    if (kIsWeb || defaultTargetPlatform != TargetPlatform.android) return;
    try {
      await const MethodChannel('oam_delivery/service').invokeMethod<void>('askNotification');
    } on Exception {
      // Le suivi passe avant : on continue sans.
    }
  }

  Future<void> openSettings() => geo.Geolocator.openAppSettings();

  Future<GeoPoint> here() async {
    await allow();
    try {
      final at = await geo.Geolocator.getCurrentPosition(
        locationSettings: const geo.LocationSettings(timeLimit: Duration(seconds: 12)),
      );
      return _keep(at).point;
    } on TimeoutException {
      throw const GpsException('Le GPS ne trouve pas encore votre position. Essayez dehors.');
    }
  }

  /// Le livreur est suivi écran éteint : Android demande alors une notification
  /// permanente, qui dit ce qui se passe.
  Stream<Fix> watch() => geo.Geolocator.getPositionStream(
    locationSettings: switch (defaultTargetPlatform) {
      _ when kIsWeb => const geo.LocationSettings(accuracy: geo.LocationAccuracy.best),
      TargetPlatform.android => geo.AndroidSettings(
        accuracy: geo.LocationAccuracy.best,
        distanceFilter: 4,
        intervalDuration: const Duration(seconds: 1),
        foregroundNotificationConfig: const geo.ForegroundNotificationConfig(
          notificationTitle: 'OAM-Delivery',
          notificationText: 'Vous êtes en service : vos clients vous voient arriver.',
          notificationChannelName: 'Service de livraison',
          enableWakeLock: true,
        ),
      ),
      TargetPlatform.iOS => geo.AppleSettings(
        accuracy: geo.LocationAccuracy.best,
        distanceFilter: 4,
        activityType: geo.ActivityType.otherNavigation,
        pauseLocationUpdatesAutomatically: false,
        allowBackgroundLocationUpdates: true,
        showBackgroundLocationIndicator: true,
      ),
      _ => const geo.LocationSettings(accuracy: geo.LocationAccuracy.best),
    },
  ).map(_keep);

  Fix _keep(geo.Position at) => last.value = (
    point: GeoPoint(at.latitude, at.longitude),
    // À l'arrêt, la direction du GPS ne veut rien dire.
    heading: at.speed > 1 && at.heading >= 0 ? at.heading : null,
    speed: at.speed >= 0 ? at.speed : null,
    accuracy: at.accuracy,
    at: at.timestamp,
  );
}
