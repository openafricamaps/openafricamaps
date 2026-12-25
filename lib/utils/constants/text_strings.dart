import 'package:flutter/foundation.dart' show kIsWeb;

/// Tous les textes de l'application (un seul endroit : traduction et maintenance faciles).
class AppTexts {
  AppTexts._();

  static const String appName = 'OpenAfricaMaps';

  // Général
  static const String retry = 'Réessayer';
  static const String close = 'Fermer';

  // Carte
  static const String searchHint = 'Chercher un lieu, un quartier…';
  static const String clearSearch = 'Effacer la recherche';
  static const String myPosition = 'Ma position';
  static const String noResultTitle = 'Aucun résultat';
  static const String noResultMessage = 'Essayez un autre mot, ou déplacez la carte puis relancez la recherche.';
  static const String pointOnMap = 'Point sur la carte';
  static const String openNow = 'Ouvert maintenant';
  static const String closedNow = 'Fermé maintenant';
  static const String call = 'Appeler';
  static const String goThere = 'Y aller';
  static const String leaveFromHere = 'Partir d\'ici';
  static const String reachable = 'Zones à 10 et 20 min';

  /// Catégories proposées sous la recherche : identifiant du service → nom affiché.
  static const Map<String, String> categories = {
    'pharmacie': 'Pharmacies',
    'restaurant-alimentation': 'Restaurants',
    'banque-transfert': 'Banques',
    'station-service': 'Stations-service',
    'sante-clinique': 'Santé',
    'marche-commerce': 'Marchés',
    'hotel-hebergement': 'Hôtels',
    'education-ecole': 'Écoles',
  };

  // Trajet
  static const String from = 'Départ';
  static const String to = 'Arrivée';
  static const String cityCenter = 'Centre de Bamako';
  static const String changeOriginHint = kIsWeb
      ? 'Pour partir d\'ailleurs, double-cliquez sur la carte.'
      : 'Pour partir d\'ailleurs, restez appuyé sur la carte.';
  static const String start = 'Démarrer';
  static const String simulate = 'Simuler';
  static const String otherRoute = 'Autre trajet';
  static const String driving = 'Voiture';
  static const String motorcycle = 'Moto';
  static const String tricycle = 'Tricycle';
  static const String truck = 'Camion';
  static const String walking = 'À pied';
  static const String cycling = 'Vélo';

  // Guidage
  static const String preparing = 'Calcul du trajet…';
  static const String then = 'Puis';
  static const String keepGoing = 'Continuez tout droit';
  static const String rerouting = 'Nouveau trajet en cours de calcul…';
  static const String offRoute = 'Vous avez quitté le trajet';
  static const String recenter = 'Recentrer';
  static const String mute = 'Couper la voix';
  static const String unmute = 'Remettre la voix';
  static const String stop = 'Arrêter';
  static const String arrived = 'Vous êtes arrivé';
  static const String finish = 'Terminer';
  static const String arrivalAt = 'Arrivée à';
  static const String simulationBadge = 'Simulation';

  // Réglages
  static const String settingsTitle = 'Réglages';
  static const String themeSection = 'Thème';
  static const String themeSystem = 'Automatique';
  static const String themeLight = 'Clair';
  static const String themeDark = 'Sombre';
  static const String themeBlack = 'Black (OLED)';
  static const String hapticsLabel = 'Vibrations';
  static const String voiceLabel = 'Consignes parlées';
  static const String serviceSection = 'Service de cartes';
  static const String serviceAddress = 'Adresse du service';
  static const String serviceHelper = 'Exemple : 192.168.1.6:3005';
  static const String serviceSilent = 'Aucune réponse à cette adresse.';
  static const String connect = 'Connecter';
  static const String cancel = 'Annuler';

  // Cartes téléchargées
  static const String offlineTitle = 'Cartes sans réseau';
  static const String offlineSubtitle = 'Garder une ville sur le téléphone';
  static const String offlineHelp =
      'Téléchargez une zone : la carte et la recherche y marchent sans connexion. Les trajets ont toujours besoin du réseau.';
  static const String offlineUse = 'Utiliser la carte téléchargée';
  static const String offlineNone = 'Ce service ne propose aucune zone pour le moment.';
  static const String offlineReady = 'Sur le téléphone';
  static const String offlineOutdated = 'Nouvelle version disponible';
  static const String offlineDownload = 'Télécharger';
  static const String offlineDelete = 'Supprimer du téléphone';

  // Erreurs
  static const String errorNetwork = 'Le service de cartes ne répond pas. Vérifiez votre connexion.';
  static const String errorNoRoute = 'Aucun trajet trouvé entre ces deux points.';
  static const String errorOutside = 'Cet endroit n\'est pas encore couvert par la carte.';
  static const String errorUnavailable = 'Cette fonction n\'est pas disponible sur ce service.';
  static const String errorBusy = 'Trop de demandes en même temps. Attendez un instant.';
  static const String errorUnknown = 'Une erreur est survenue. Réessayez.';
  static const String positionRefused = 'La position est refusée. Autorisez-la dans les réglages du téléphone.';
  static const String positionOff = 'Activez la localisation du téléphone.';
  static const String positionFailed = 'Position introuvable pour le moment.';
}
