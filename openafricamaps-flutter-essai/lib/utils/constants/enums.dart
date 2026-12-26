/* --
      Énumérations de l'application (elles ne peuvent pas être déclarées dans une classe).
-- */

/// Choix de thème proposé dans les réglages. `black` = sombre avec fond #000 (écrans OLED).
enum AppThemeChoice { system, clair, sombre, black }

/// État d'un chargement de données (à brancher sur `LoadingSwitcher`).
enum ViewState { idle, loading, success, error }
