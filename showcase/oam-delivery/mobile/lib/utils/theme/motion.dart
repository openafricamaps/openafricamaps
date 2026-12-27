import 'package:flutter/widgets.dart';

/// Le geste du marché : vif, net, sans rebond. Rien ne bouge si le téléphone
/// demande moins d'animations.
abstract final class Motion {
  static const quick = Duration(milliseconds: 140);
  static const normal = Duration(milliseconds: 260);
  static const fill = Duration(milliseconds: 700);
  static const curve = Cubic(0.2, 0, 0, 1);

  static bool still(BuildContext context) => MediaQuery.disableAnimationsOf(context);
  static Duration of(BuildContext context, Duration duration) => still(context) ? Duration.zero : duration;
}
