// Identité de l'app : le SEUL endroit où l'on déclare la couleur de marque, la forme (variante) et le mouvement.

import 'package:flutter/material.dart';
import 'package:openafricamaps_mobile/utils/theme/design_tokens.dart';
import 'package:openafricamaps_mobile/utils/theme/motion_personality.dart';

/// Latérite : la couleur du logo et du site OpenAfricaMaps.
const Color brandAccent = Color(0xFFC4502A);

const DesignVariant appVariant = DesignVariant.soft;

/// Utilitaire : on lit cette app en conduisant, rien ne doit rebondir.
final MotionTheme appMotion = MotionTheme.utility;

const String appFontFamily = 'Fira Sans';
