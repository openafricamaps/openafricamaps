import 'package:openafricamaps/openafricamaps.dart';

/// Ce que l'écran de guidage reçoit de la carte.
class Trip {
  const Trip({
    required this.origin,
    required this.destination,
    required this.destinationName,
    required this.mode,
    required this.simulated,
  });

  final GeoPoint origin;
  final GeoPoint destination;
  final String destinationName;
  final TransportMode mode;

  /// Le véhicule avance tout seul le long du trajet, sans GPS.
  final bool simulated;
}
