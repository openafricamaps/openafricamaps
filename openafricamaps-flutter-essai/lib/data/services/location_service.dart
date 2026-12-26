import 'package:geolocator/geolocator.dart';
import 'package:openafricamaps/openafricamaps.dart';
import 'package:openafricamaps_mobile/utils/constants/text_strings.dart';

/// Position donnée par le téléphone. `heading` et `speed` sont absents quand le téléphone ne les connaît pas.
typedef Fix = ({GeoPoint point, double? heading, double? speed});

/// La position est refusée, coupée ou introuvable : [message] est fait pour l'utilisateur.
class LocationFailure implements Exception {
  const LocationFailure(this.message);

  final String message;
}

class LocationService {
  Future<Fix> current() async {
    await _ensureAllowed();
    try {
      return _read(
        await Geolocator.getCurrentPosition(
          locationSettings: const LocationSettings(timeLimit: Duration(seconds: 15)),
        ),
      );
    } on Exception {
      throw const LocationFailure(AppTexts.positionFailed);
    }
  }

  /// Une position par seconde environ, tant que l'écran de guidage écoute.
  Stream<Fix> follow() async* {
    await _ensureAllowed();
    yield* Geolocator.getPositionStream(
      locationSettings: const LocationSettings(accuracy: LocationAccuracy.bestForNavigation),
    ).map(_read);
  }

  Future<void> _ensureAllowed() async {
    if (!await Geolocator.isLocationServiceEnabled()) throw const LocationFailure(AppTexts.positionOff);
    var permission = await Geolocator.checkPermission();
    if (permission == LocationPermission.denied) permission = await Geolocator.requestPermission();
    if (permission == LocationPermission.denied || permission == LocationPermission.deniedForever) {
      throw const LocationFailure(AppTexts.positionRefused);
    }
  }

  /// À l'arrêt, le téléphone donne un cap au hasard : on ne le garde qu'en mouvement.
  static Fix _read(Position position) {
    final moving = position.speed.isFinite && position.speed > 1.5;
    return (
      point: GeoPoint(position.latitude, position.longitude),
      heading: moving && position.heading.isFinite && position.heading >= 0 ? position.heading : null,
      speed: position.speed.isFinite && position.speed >= 0 ? position.speed : null,
    );
  }
}
