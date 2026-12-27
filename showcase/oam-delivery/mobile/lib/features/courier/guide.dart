import 'dart:async';

import 'package:get/get.dart';
import 'package:oam_delivery/data/models/models.dart';
import 'package:oam_delivery/data/services/gps.dart';
import 'package:openafricamaps/openafricamaps.dart';

/// Ce qui peut empêcher le guidage, avec les mots de l'écran.
enum GuideProblem {
  noRoute('Aucune route connue ne mène là. Suivez la carte, ou appelez.'),
  offline('Pas de réseau. Le trajet déjà tracé reste à l’écran.');

  const GuideProblem(this.message);
  final String message;
}

/// Le guidage vers un arrêt : la session du SDK, nourrie des positions du
/// livreur, et ce qu'elle annonce à voix haute.
class Guide {
  Guide({
    required this.stop,
    required Future<Json> Function(String stopId, GeoPoint from) load,
    required this.say,
    DateTime Function() now = DateTime.now,
  }) {
    session = NavigationSession.withLoader(
      (from, _) async {
        final answer = await load(stop.id, from);
        final routes = (answer['data'] as Json)['routes'] as List<dynamic>;
        return routes.isEmpty ? null : OamRoute.fromJson(routes.first as Json);
      },
      destination: stop.place.point,
      // Une moto est là quand on la voit : le point est souvent celui de la rue, pas de la porte.
      options: const NavigationOptions(lang: 'fr', arrivalRadiusMeters: 35),
      now: now,
    );
    _events = session.events.listen(_hear);
  }

  final TourStop stop;
  final void Function(String text) say;
  late final NavigationSession session;
  late final StreamSubscription<NavigationEvent> _events;

  final state = Rxn<NavigationState>();
  final route = <GeoPoint>[].obs;
  final problem = Rxn<GuideProblem>();
  final arrived = false.obs;

  Future<void> start(Fix from) async {
    problem.value = null;
    try {
      state.value = await session.start(from.point);
      route.assignAll(session.route?.points ?? const []);
    } on NavigationException {
      problem.value = GuideProblem.noRoute;
    }
  }

  void move(Fix at) {
    state.value = session.updatePosition(at.point, heading: at.heading, speed: at.speed);
  }

  void _hear(NavigationEvent event) {
    switch (event) {
      case AnnouncementEvent():
        say(spokenTurn(event, stop.place.label));
      case ReroutingEvent():
        say('Nouveau trajet.');
      case ReroutedEvent(route: final next):
        route.assignAll(next.points);
        problem.value = null;
      case ArrivalEvent():
        arrived.value = true;
        say('Vous êtes arrivé chez ${stop.isPickup ? stop.place.label : stop.contactName}.');
      case ProblemEvent(:final error) when error.code == NavigationErrorCode.rerouteFailed:
        problem.value = GuideProblem.offline;
      case ProblemEvent() || ProgressEvent() || ManeuverEvent() || OffRouteEvent() || WaypointEvent():
        break;
    }
  }

  void dispose() {
    _events.cancel();
    session.dispose();
  }
}

/// Ce que la voix dit : la distance qui reste vraiment, puis la manœuvre.
String spokenTurn(AnnouncementEvent event, String destination) {
  final text = turnWords(event.maneuver, destination);
  if (event.stage == AnnouncementStage.now) return '$text.';
  final meters = (event.distanceMeters / 10).round() * 10;
  return 'Dans $meters mètres, ${text[0].toLowerCase()}${text.substring(1)}.';
}

/// Une manœuvre, au « vous » et sans distance. Le SDK en écrit une aussi, mais il
/// tutoie et y fige la distance du calcul : « Dans 300 mètres » resterait à
/// l'écran à quarante mètres du virage.
String turnWords(RouteManeuver? turn, String destination) {
  if (turn == null) return 'Continuez';
  final side = switch (turn.modifier) {
    ManeuverModifier.left || ManeuverModifier.slightLeft || ManeuverModifier.sharpLeft => 'à gauche',
    ManeuverModifier.right || ManeuverModifier.slightRight || ManeuverModifier.sharpRight => 'à droite',
    _ => null,
  };
  final act = switch ((turn.type, turn.modifier)) {
    (ManeuverType.arrive, _) => 'Vous arrivez à $destination',
    (ManeuverType.depart, _) => 'Partez',
    (ManeuverType.roundabout, _) => switch (turn.exit) {
      null => 'Prenez le rond-point',
      1 => 'Au rond-point, prenez la première sortie',
      final exit => 'Au rond-point, prenez la sortie $exit',
    },
    (_, ManeuverModifier.uturn) => 'Faites demi-tour',
    (_, ManeuverModifier.slightLeft || ManeuverModifier.slightRight) => 'Serrez $side',
    (ManeuverType.fork || ManeuverType.ramp || ManeuverType.merge, _) when side != null => 'Serrez $side',
    (_, _) when side != null => 'Tournez $side',
    _ => 'Continuez tout droit',
  };
  final street = turn.streetName;
  return turn.type == ManeuverType.arrive || street == null || street.isEmpty
      ? act
      : '$act sur ${_the(street)}';
}

/// « Rue 40 » se dit « la rue 40 », « Avenue Al Quds », « l'avenue Al Quds ».
String _the(String street) {
  final cut = street.indexOf(' ');
  final kind = (cut < 0 ? street : street.substring(0, cut)).toLowerCase();
  final article = switch (kind) {
    'rue' || 'route' || 'ruelle' || 'place' || 'piste' || 'voie' => 'la ',
    'avenue' || 'allée' || 'autoroute' || 'échangeur' => 'l’',
    'boulevard' || 'pont' || 'chemin' || 'passage' || 'quai' || 'rond-point' => 'le ',
    _ => null,
  };
  return article == null || cut < 0 ? street : '$article$kind${street.substring(cut)}';
}
