import 'package:flutter/material.dart';
import 'package:openafricamaps_mobile/utils/theme/design_tokens.dart';

/// Un choix parmi quelques-uns : catégorie ou moyen de transport. La hauteur vient du parent.
class ChoicePill extends StatelessWidget {
  const ChoicePill({
    super.key,
    required this.icon,
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final IconData icon;
  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final scheme = context.scheme;
    final ink = selected ? scheme.onPrimary : scheme.onSurface;
    return Semantics(
      button: true,
      selected: selected,
      child: Material(
        color: selected ? scheme.primary : scheme.surfaceContainer,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(context.shape.component),
          side: BorderSide(
            color: selected ? scheme.primary : scheme.outlineVariant,
            width: context.shape.borderWidth,
          ),
        ),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: Padding(
            padding: EdgeInsets.symmetric(horizontal: context.gap(12)),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(icon, size: 18, color: ink),
                SizedBox(width: context.gap(8)),
                Text(label, style: Theme.of(context).textTheme.labelLarge?.copyWith(color: ink)),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
