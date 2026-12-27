import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:iconsax_plus/iconsax_plus.dart';
import 'package:oam_delivery/utils/theme/design_tokens.dart';

enum FieldKind { text, phone, password, newPassword, name, note }

/// Un champ : son nom au-dessus, toujours lisible, et l'erreur juste dessous.
class LabeledField extends StatefulWidget {
  const LabeledField({
    super.key,
    required this.label,
    required this.controller,
    this.id,
    this.hint,
    this.kind = FieldKind.text,
    this.error,
    this.last = false,
    this.onSubmitted,
    this.onChanged,
    this.maxLength,
  });
  final String label;
  final String? id, hint, error;
  final TextEditingController controller;
  final FieldKind kind;
  final bool last;
  final VoidCallback? onSubmitted;
  final ValueChanged<String>? onChanged;
  final int? maxLength;

  @override
  State<LabeledField> createState() => _LabeledFieldState();
}

class _LabeledFieldState extends State<LabeledField> {
  bool _hidden = true;

  @override
  Widget build(BuildContext context) {
    final kind = widget.kind;
    final secret = kind == FieldKind.password || kind == FieldKind.newPassword;
    return Padding(
      padding: const EdgeInsets.only(bottom: 16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          ExcludeSemantics(child: Text(widget.label, style: context.text.labelMedium)),
          const SizedBox(height: 7),
          Semantics(
            identifier: widget.id,
            label: widget.label,
            child: TextField(
              controller: widget.controller,
              obscureText: secret && _hidden,
              keyboardType: switch (kind) {
                FieldKind.phone => TextInputType.phone,
                FieldKind.note => TextInputType.multiline,
                FieldKind.name => TextInputType.name,
                _ => TextInputType.text,
              },
              textCapitalization: switch (kind) {
                FieldKind.name => TextCapitalization.words,
                FieldKind.note || FieldKind.text => TextCapitalization.sentences,
                _ => TextCapitalization.none,
              },
              autofillHints: switch (kind) {
                FieldKind.phone => const [AutofillHints.telephoneNumberNational],
                FieldKind.password => const [AutofillHints.password],
                FieldKind.newPassword => const [AutofillHints.newPassword],
                FieldKind.name => const [AutofillHints.name],
                _ => null,
              },
              inputFormatters: [
                if (kind == FieldKind.phone) FilteringTextInputFormatter.allow(RegExp(r'[\d +]')),
                if (widget.maxLength != null) LengthLimitingTextInputFormatter(widget.maxLength),
              ],
              minLines: kind == FieldKind.note ? 2 : 1,
              maxLines: kind == FieldKind.note ? 4 : 1,
              textInputAction: kind == FieldKind.note
                  ? TextInputAction.newline
                  : widget.last
                  ? TextInputAction.done
                  : TextInputAction.next,
              onChanged: widget.onChanged,
              onSubmitted: (_) => widget.onSubmitted?.call(),
              style: context.text.bodyLarge,
              decoration: InputDecoration(
                hintText: widget.hint,
                errorText: widget.error,
                suffixIcon: !secret
                    ? null
                    : IconButton(
                        tooltip: _hidden ? 'Montrer le mot de passe' : 'Cacher le mot de passe',
                        onPressed: () => setState(() => _hidden = !_hidden),
                        icon: Icon(_hidden ? IconsaxPlusLinear.eye : IconsaxPlusLinear.eye_slash, size: 21),
                      ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// Plus et moins, avec le nombre au milieu.
class QuantityStepper extends StatelessWidget {
  const QuantityStepper({
    super.key,
    required this.value,
    required this.onChanged,
    required this.name,
    this.id,
  });
  final int value;
  final ValueChanged<int> onChanged;
  final String name;
  final String? id;

  @override
  Widget build(BuildContext context) {
    // La clé garde le même bouton sous le doigt et sous le lecteur d'écran : sans elle,
    // « Ajouter » devient « Enlever » au premier appui, et le second retire l'article.
    Widget button(IconData icon, String label, int next, String suffix) => Semantics(
      key: ValueKey(suffix),
      identifier: id == null ? null : '$id-$suffix',
      child: IconButton(
        tooltip: '$label, $name',
        onPressed: next < 0 || next > 50 ? null : () => onChanged(next),
        style: IconButton.styleFrom(
          backgroundColor: suffix == 'add' ? context.scheme.primary : context.scheme.surfaceContainerHigh,
          foregroundColor: suffix == 'add' ? context.scheme.onPrimary : context.scheme.onSurface,
          minimumSize: const Size(48, 48),
          padding: EdgeInsets.zero,
        ),
        icon: Icon(icon, size: 22),
      ),
    );
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        if (value > 0) ...[
          button(IconsaxPlusLinear.minus, 'Enlever', value - 1, 'remove'),
          SizedBox(
            width: 34,
            child: Semantics(
              label: '$value $name',
              child: ExcludeSemantics(
                child: Text('$value', textAlign: TextAlign.center, style: context.code(22)),
              ),
            ),
          ),
        ],
        button(IconsaxPlusLinear.add, 'Ajouter', value + 1, 'add'),
      ],
    );
  }
}

/// Un choix parmi quelques-uns, en pastilles.
class Pill extends StatelessWidget {
  const Pill({
    super.key,
    required this.label,
    required this.selected,
    required this.onTap,
    this.icon,
    this.id,
  });
  final String label;
  final bool selected;
  final VoidCallback onTap;
  final IconData? icon;
  final String? id;

  @override
  Widget build(BuildContext context) {
    final ink = selected ? context.scheme.onPrimary : context.scheme.onSurface;
    return MergeSemantics(
      child: Semantics(
        identifier: id,
        button: true,
        selected: selected,
        child: Material(
          color: selected ? context.scheme.primary : context.scheme.surfaceContainer,
          borderRadius: BorderRadius.circular(99),
          clipBehavior: Clip.antiAlias,
          child: InkWell(
            onTap: onTap,
            child: ConstrainedBox(
              constraints: const BoxConstraints(minHeight: 48),
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 16),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    if (icon != null) ...[Icon(icon, size: 18, color: ink), const SizedBox(width: 7)],
                    Text(label, style: context.text.labelMedium?.copyWith(color: ink)),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
