/// Tailles FIXES uniquement (icônes, zones tactiles). Les rayons et les espacements ne sont PAS ici :
/// ils dépendent de la variante de design du projet.
///   • espacement : `context.gap(16)`           • rayon : `context.shape.component / card / sheet`
class AppSizes {
  AppSizes._();

  // Icônes
  static const double iconXs = 12;
  static const double iconSm = 16;
  static const double iconMd = 24;
  static const double iconLg = 32;

  // Zone tactile minimale (Material 48 dp, iOS 44 pt)
  static const double minTouchTarget = 48;

  // Divers
  static const double appBarHeight = 56;
  static const double imageThumbSize = 80;
  static const double dividerHeight = 1;
  static const double loadingIndicatorSize = 24;
}
