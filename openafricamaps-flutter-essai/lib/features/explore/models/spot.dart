import 'package:openafricamaps/openafricamaps.dart';
import 'package:openafricamaps_mobile/utils/constants/text_strings.dart';

/// Un endroit affiché dans l'app : lieu, adresse ou point choisi sur la carte.
class Spot {
  const Spot({required this.id, required this.title, required this.point, this.subtitle, this.place});

  Spot.place(Place place)
    : this(
        id: place.id,
        title: place.name,
        subtitle: _join([
          AppTexts.categories[place.category?.slug] ?? place.category?.name,
          place.locality?.name ?? place.area?.name,
        ]),
        point: place.location,
        place: place,
      );

  final String id;
  final String title;
  final String? subtitle;
  final GeoPoint point;

  /// Présent quand le service en sait plus : téléphone, horaires, adresse.
  final Place? place;

  /// Une adresse sans position ne peut pas être montrée sur la carte.
  static Spot? address(GeocodeResult result) {
    final point = result.location;
    if (point == null) return null;
    return Spot(
      id: 'adresse-${result.id ?? '${point.latitude},${point.longitude}'}',
      title: result.name,
      subtitle: result.displayName == result.name ? null : result.displayName,
      point: point,
    );
  }

  static String? _join(List<String?> parts) {
    final text = parts.nonNulls.where((part) => part.isNotEmpty).join(' · ');
    return text.isEmpty ? null : text;
  }
}
