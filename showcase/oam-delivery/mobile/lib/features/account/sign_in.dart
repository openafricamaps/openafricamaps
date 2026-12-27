import 'package:flutter/material.dart';
import 'package:iconsax_plus/iconsax_plus.dart';
import 'package:oam_delivery/common/go.dart';
import 'package:oam_delivery/common/widgets/app_page.dart';
import 'package:oam_delivery/common/widgets/basin.dart';
import 'package:oam_delivery/common/widgets/enamel.dart';
import 'package:oam_delivery/common/widgets/fields.dart';
import 'package:oam_delivery/data/models/models.dart';
import 'package:oam_delivery/data/services/api.dart';
import 'package:oam_delivery/utils/device/haptics.dart';
import 'package:oam_delivery/utils/theme/design_tokens.dart';

/// Demande une connexion si besoin. Vrai si la personne est entrée.
Future<bool> ensureSignedIn(BuildContext context) async =>
    Api.to.me.value != null || (await go<bool>(context, const SignInScreen()) ?? false);

/// Entrer, ou ouvrir un compte : la même page, un autre bouton.
class SignInScreen extends StatefulWidget {
  const SignInScreen({super.key, this.courier = false, this.create = false});
  final bool courier, create;
  @override
  State<SignInScreen> createState() => _SignInScreenState();
}

class _SignInScreenState extends State<SignInScreen> {
  final _name = TextEditingController();
  final _phone = TextEditingController();
  final _password = TextEditingController();
  final _model = TextEditingController();
  final _plate = TextEditingController();
  final _licence = TextEditingController();
  late bool _create = widget.create;
  VehicleKind _vehicle = VehicleKind.moto;
  bool _busy = false;
  ApiException? _refusal;
  String? _failure;

  bool get _asCourier => _create && widget.courier;

  @override
  void dispose() {
    for (final field in [_name, _phone, _password, _model, _plate, _licence]) {
      field.dispose();
    }
    super.dispose();
  }

  String? _errorOf(String field) => _refusal?.field == field ? _refusal!.message : null;

  Future<void> _send() async {
    setState(() {
      _busy = true;
      _refusal = null;
      _failure = null;
    });
    final account = {'phone': _phone.text, 'password': _password.text};
    try {
      final session = await Api.to.post(
        !_create
            ? '/auth/login'
            : _asCourier
            ? '/auth/register-courier'
            : '/auth/register',
        {
          ...account,
          if (_create) 'name': _name.text,
          if (_asCourier) ...{
            'vehicle': _vehicle.name,
            'model': _model.text,
            'plate': _plate.text,
            'licence': _licence.text,
          },
        },
      );
      await Api.to.enter(session! as Json);
      await Haptics.success();
      if (mounted) Navigator.of(context).pop(true);
    } on ApiException catch (error) {
      setState(() => error.field == null ? _failure = error.message : _refusal = error);
    } on OfflineException catch (error) {
      setState(() => _failure = '$error');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => AppPage(
    title: !_create
        ? 'Entrer'
        : widget.courier
        ? 'Devenir livreur'
        : 'Ouvrir un compte',
    footer: EnamelButton(
      id: 'sign-in-send',
      label: !_create
          ? 'Entrer'
          : widget.courier
          ? 'Envoyer ma demande'
          : 'Ouvrir mon compte',
      busy: _busy,
      onPressed: _send,
    ),
    body: AutofillGroup(
      child: ListView(
        padding: const EdgeInsets.fromLTRB(Shape.page, 22, Shape.page, 12),
        children: [
          if (_asCourier) ...[
            Text('Votre véhicule', style: context.text.labelMedium),
            const SizedBox(height: 10),
            Row(
              children: [
                for (final kind in VehicleKind.values)
                  Expanded(
                    child: Named(
                      id: 'vehicle-${kind.name}',
                      button: true,
                      selected: kind == _vehicle,
                      child: InkWell(
                        borderRadius: BorderRadius.circular(Shape.control),
                        onTap: () {
                          Haptics.select();
                          setState(() => _vehicle = kind);
                        },
                        child: Padding(
                          padding: const EdgeInsets.symmetric(vertical: 6),
                          child: Column(
                            children: [
                              MotifBasin(kind.name, size: 66, dim: kind != _vehicle),
                              const SizedBox(height: 6),
                              Text(
                                kind.label,
                                style: context.text.labelMedium?.copyWith(
                                  color: kind == _vehicle
                                      ? context.scheme.primary
                                      : context.scheme.onSurfaceVariant,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                  ),
              ],
            ),
            const SizedBox(height: 18),
          ],
          if (_create)
            LabeledField(
              id: 'name',
              label: 'Nom et prénom',
              controller: _name,
              kind: FieldKind.name,
              hint: 'Awa Traoré',
              error: _errorOf('name'),
              maxLength: 80,
            ),
          LabeledField(
            id: 'phone',
            label: 'Numéro de téléphone',
            controller: _phone,
            kind: FieldKind.phone,
            hint: '76 12 34 56',
            error: _errorOf('phone'),
          ),
          LabeledField(
            id: 'password',
            label: 'Mot de passe',
            controller: _password,
            kind: _create ? FieldKind.newPassword : FieldKind.password,
            hint: _create ? '8 caractères au moins' : null,
            error: _errorOf('password'),
            last: !_asCourier,
            onSubmitted: _asCourier ? null : _send,
          ),
          if (_asCourier) ...[
            LabeledField(
              id: 'model',
              label: 'Marque et couleur',
              controller: _model,
              hint: 'KTM Power K rouge',
              error: _errorOf('model'),
              maxLength: 40,
            ),
            LabeledField(
              id: 'plate',
              label: 'Plaque',
              controller: _plate,
              hint: 'AB 1234 MD',
              error: _errorOf('plate'),
              maxLength: 16,
            ),
            LabeledField(
              id: 'licence',
              label: 'Numéro du permis ou de la pièce',
              controller: _licence,
              error: _errorOf('licence'),
              last: true,
              maxLength: 32,
            ),
            Text(
              'L’administration vérifie chaque livreur avant sa première course.',
              style: context.text.bodySmall?.copyWith(color: context.scheme.onSurfaceVariant),
            ),
          ],
          if (_failure != null)
            Semantics(
              liveRegion: true,
              child: Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Icon(IconsaxPlusLinear.warning_2, color: context.scheme.error, size: 20),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        _failure!,
                        style: context.text.bodyMedium?.copyWith(color: context.scheme.error),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          Align(
            alignment: Alignment.centerLeft,
            child: Named(
              id: 'sign-in-switch',
              button: true,
              child: TextButton(
                onPressed: () => setState(() {
                  _create = !_create;
                  _refusal = null;
                  _failure = null;
                }),
                style: TextButton.styleFrom(padding: const EdgeInsets.symmetric(horizontal: 4)),
                child: Text(_create ? 'J’ai déjà un compte' : 'Je n’ai pas de compte'),
              ),
            ),
          ),
        ],
      ),
    ),
  );
}
