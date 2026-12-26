// mobile-designer-v2 · forms.dart
// Champs typés (clavier, action, autofill), mot de passe + checklist, formulaire complet.
// Dépendances : iconsax_plus. Emplacement dans le kit : lib/common/widgets/. Analysé avec flutter analyze (Flutter 3.47) et testé.

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:iconsax_plus/iconsax_plus.dart';

import 'package:openafricamaps_mobile/utils/device/haptics.dart';

/// Un type de champ = un clavier, une action, un autofill, une casse. Plus jamais « champ texte générique ».
enum FieldKind { name, email, password, newPassword, phone, otp, number, amount, search, multiline, url }

class _Preset {
  const _Preset(this.keyboard, this.action, this.hints, {this.caps = TextCapitalization.none, this.autocorrect = false, this.formatters});
  final TextInputType keyboard;
  final TextInputAction action;
  final List<String> hints;
  final TextCapitalization caps;
  final bool autocorrect;
  final List<TextInputFormatter>? formatters;
}

final _presets = <FieldKind, _Preset>{
  FieldKind.name: const _Preset(TextInputType.name, TextInputAction.next, [AutofillHints.name], caps: TextCapitalization.words, autocorrect: true),
  FieldKind.email: const _Preset(TextInputType.emailAddress, TextInputAction.next, [AutofillHints.email]),
  FieldKind.password: const _Preset(TextInputType.visiblePassword, TextInputAction.done, [AutofillHints.password]),
  FieldKind.newPassword: const _Preset(TextInputType.visiblePassword, TextInputAction.next, [AutofillHints.newPassword]),
  FieldKind.phone: const _Preset(TextInputType.phone, TextInputAction.next, [AutofillHints.telephoneNumber]),
  FieldKind.otp: _Preset(TextInputType.number, TextInputAction.done, const [AutofillHints.oneTimeCode], formatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(6)]),
  FieldKind.number: _Preset(const TextInputType.numberWithOptions(), TextInputAction.next, const [], formatters: [FilteringTextInputFormatter.digitsOnly]),
  FieldKind.amount: _Preset(const TextInputType.numberWithOptions(decimal: true), TextInputAction.done, const [], formatters: [FilteringTextInputFormatter.allow(RegExp(r'[0-9.,]'))]),
  FieldKind.url: const _Preset(TextInputType.url, TextInputAction.done, [AutofillHints.url]),
  FieldKind.search: const _Preset(TextInputType.text, TextInputAction.search, [], autocorrect: true),
  FieldKind.multiline: const _Preset(TextInputType.multiline, TextInputAction.newline, [], caps: TextCapitalization.sentences, autocorrect: true),
};

class AppTextField extends StatefulWidget {
  const AppTextField({
    super.key,
    required this.kind,
    required this.label,
    this.controller,
    this.focusNode,
    this.helper,
    this.validator,
    this.onSubmitted,
    this.last = false,
  });

  final FieldKind kind;
  final String label;
  final TextEditingController? controller;
  final FocusNode? focusNode;
  final String? helper;
  final FormFieldValidator<String>? validator;
  final ValueChanged<String>? onSubmitted;
  final bool last; // dernier champ du formulaire : « Terminé » au lieu de « Suivant »

  @override
  State<AppTextField> createState() => _AppTextFieldState();
}

class _AppTextFieldState extends State<AppTextField> {
  bool _hidden = true;

  bool get _secret => widget.kind == FieldKind.password || widget.kind == FieldKind.newPassword;

  @override
  Widget build(BuildContext context) {
    final p = _presets[widget.kind]!;
    final scheme = Theme.of(context).colorScheme;
    return TextFormField(
      controller: widget.controller,
      focusNode: widget.focusNode,
      keyboardType: p.keyboard,
      textInputAction: widget.last && p.action == TextInputAction.next ? TextInputAction.done : p.action,
      autofillHints: p.hints.isEmpty ? null : p.hints,
      textCapitalization: p.caps,
      autocorrect: p.autocorrect,
      enableSuggestions: p.autocorrect,
      obscureText: _secret && _hidden,
      inputFormatters: p.formatters,
      maxLines: widget.kind == FieldKind.multiline ? 5 : 1,
      minLines: widget.kind == FieldKind.multiline ? 3 : 1,
      // Clavier iOS sombre dans les thèmes sombre et black (sinon : clavier blanc éblouissant).
      keyboardAppearance: Theme.of(context).brightness,
      // Le champ focalisé reste visible AU-DESSUS du clavier et du bouton collé en bas.
      scrollPadding: const EdgeInsets.only(bottom: 140),
      // Valide quand on quitte le champ, pas à chaque frappe (sauf checklist de mot de passe).
      autovalidateMode: AutovalidateMode.onUnfocus,
      validator: widget.validator,
      onFieldSubmitted: widget.onSubmitted,
      // Ferme le clavier en tapant à côté (sur iOS, le pavé numérique n'a pas de touche « Retour »).
      onTapOutside: (_) => FocusManager.instance.primaryFocus?.unfocus(),
      style: widget.kind == FieldKind.otp
          ? Theme.of(context).textTheme.headlineSmall?.copyWith(letterSpacing: 8, fontFeatures: const [FontFeature.tabularFigures()])
          : null,
      decoration: InputDecoration(
        labelText: widget.label, // label flottant : la consigne reste visible pendant la saisie
        helperText: widget.helper,
        suffixIcon: _secret
            ? IconButton(
                tooltip: _hidden ? 'Afficher le mot de passe' : 'Masquer le mot de passe',
                onPressed: () => setState(() => _hidden = !_hidden),
                icon: AnimatedSwitcher(
                  duration: const Duration(milliseconds: 200),
                  transitionBuilder: (c, a) => RotationTransition(turns: Tween(begin: 0.85, end: 1.0).animate(a), child: FadeTransition(opacity: a, child: c)),
                  child: Icon(_hidden ? IconsaxPlusLinear.eye : IconsaxPlusLinear.eye_slash, key: ValueKey(_hidden), color: scheme.onSurfaceVariant),
                ),
              )
            : null,
      ),
    );
  }
}

/// Règles de mot de passe qui se cochent pendant la frappe (au lieu d'une erreur rouge après « Valider »).
class PasswordChecklist extends StatelessWidget {
  const PasswordChecklist({super.key, required this.controller});
  final TextEditingController controller;

  static final _rules = <(String, bool Function(String))>[
    ('8 caractères minimum', (s) => s.length >= 8),
    ('Un chiffre', (s) => RegExp(r'\d').hasMatch(s)),
    ('Une majuscule', (s) => RegExp(r'[A-Z]').hasMatch(s)),
  ];

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return ValueListenableBuilder<TextEditingValue>(
      valueListenable: controller,
      builder: (_, v, _) => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        for (final (label, test) in _rules)
          Padding(
            padding: const EdgeInsets.only(top: 4),
            child: Row(children: [
              AnimatedSwitcher(
                duration: const Duration(milliseconds: 200),
                transitionBuilder: (c, a) => ScaleTransition(scale: a, child: c),
                child: test(v.text)
                    ? Icon(IconsaxPlusBold.tick_circle, key: const ValueKey('ok'), size: 18, color: scheme.primary)
                    : Icon(IconsaxPlusLinear.minus_cirlce, key: const ValueKey('todo'), size: 18, color: scheme.onSurfaceVariant),
              ),
              const SizedBox(width: 8),
              Text(label, style: Theme.of(context).textTheme.bodySmall?.copyWith(color: test(v.text) ? scheme.onSurface : scheme.onSurfaceVariant)),
            ]),
          ),
      ]),
    );
  }
}

/// Écran de formulaire complet : défilement + clavier + bouton principal toujours visible.
class SignUpForm extends StatefulWidget {
  const SignUpForm({super.key, required this.onSubmit});
  final Future<void> Function() onSubmit;

  @override
  State<SignUpForm> createState() => _SignUpFormState();
}

class _SignUpFormState extends State<SignUpForm> {
  final _form = GlobalKey<FormState>();
  final _name = TextEditingController(), _email = TextEditingController(), _pass = TextEditingController();
  final _nameF = FocusNode(), _emailF = FocusNode(), _passF = FocusNode();
  bool _busy = false;

  String? _required(String? v) => (v == null || v.trim().isEmpty) ? 'Champ requis' : null;
  String? _emailRule(String? v) => RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$').hasMatch(v ?? '') ? null : 'Adresse e-mail invalide';

  Future<void> _submit() async {
    if (!_form.currentState!.validate()) {
      // Place le curseur sur la première erreur au lieu de laisser l'utilisateur chercher.
      if (_required(_name.text) != null) {
        _nameF.requestFocus();
      } else if (_emailRule(_email.text) != null) {
        _emailF.requestFocus();
      } else {
        _passF.requestFocus();
      }
      Haptics.error();
      return;
    }
    setState(() => _busy = true); // grisé dès le premier tap
    await widget.onSubmit();
    if (mounted) setState(() => _busy = false);
  }

  @override
  void dispose() {
    for (final c in [_name, _email, _pass]) {
      c.dispose();
    }
    for (final f in [_nameF, _emailF, _passF]) {
      f.dispose();
    }
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        // resizeToAvoidBottomInset reste à true : le corps rétrécit, le bouton du bas remonte avec le clavier.
        body: SafeArea(
          child: Column(children: [
            Expanded(
              child: Form(
                key: _form,
                child: AutofillGroup(
                  child: FocusTraversalGroup(
                    policy: OrderedTraversalPolicy(),
                    child: ListView(
                      keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
                      padding: const EdgeInsets.fromLTRB(24, 24, 24, 16),
                      children: [
                        Text('Créer un compte', style: Theme.of(context).textTheme.headlineSmall),
                        const SizedBox(height: 24),
                        AppTextField(kind: FieldKind.name, label: 'Nom complet', controller: _name, focusNode: _nameF, validator: _required),
                        const SizedBox(height: 16),
                        AppTextField(kind: FieldKind.email, label: 'E-mail', controller: _email, focusNode: _emailF, validator: _emailRule),
                        const SizedBox(height: 16),
                        AppTextField(kind: FieldKind.newPassword, label: 'Mot de passe', controller: _pass, focusNode: _passF, last: true, onSubmitted: (_) => _submit()),
                        const SizedBox(height: 8),
                        PasswordChecklist(controller: _pass),
                      ],
                    ),
                  ),
                ),
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(24, 8, 24, 16),
              child: FilledButton(
                onPressed: _busy ? null : _submit,
                style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(48)),
                child: _busy ? const SizedBox.square(dimension: 20, child: CircularProgressIndicator(strokeWidth: 2)) : const Text('Continuer'),
              ),
            ),
          ]),
        ),
      );
}
