import 'package:flutter/material.dart';
import 'package:openafricamaps_mobile/utils/theme/design_tokens.dart';

/// Bouton carré de 48 dp posé sur la carte.
class MapButton extends StatelessWidget {
  const MapButton({super.key, required this.icon, required this.label, required this.onTap, this.busy = false});

  final IconData icon;
  final String label;
  final VoidCallback onTap;
  final bool busy;

  @override
  Widget build(BuildContext context) => Tooltip(
    message: label,
    child: Semantics(
      button: true,
      label: label,
      child: AppSurface(
        radius: context.shape.component,
        padding: EdgeInsets.zero,
        onTap: busy ? null : onTap,
        child: SizedBox.square(
          dimension: 48,
          child: Center(
            child: busy
                ? const SizedBox.square(dimension: 20, child: CircularProgressIndicator(strokeWidth: 2))
                : Icon(icon, color: context.scheme.onSurface),
          ),
        ),
      ),
    ),
  );
}
