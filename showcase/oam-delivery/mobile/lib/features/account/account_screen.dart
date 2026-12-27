import 'package:flutter/material.dart';
import 'package:get/get.dart';
import 'package:iconsax_plus/iconsax_plus.dart';
import 'package:oam_delivery/common/go.dart';
import 'package:oam_delivery/common/widgets/app_page.dart';
import 'package:oam_delivery/common/widgets/basin.dart';
import 'package:oam_delivery/common/widgets/enamel.dart';
import 'package:oam_delivery/common/widgets/fields.dart';
import 'package:oam_delivery/common/widgets/states.dart';
import 'package:oam_delivery/common/widgets/tags.dart';
import 'package:oam_delivery/data/models/models.dart';
import 'package:oam_delivery/data/repositories/orders.dart';
import 'package:oam_delivery/data/services/api.dart';
import 'package:oam_delivery/data/services/outbox.dart';
import 'package:oam_delivery/data/services/voice.dart';
import 'package:oam_delivery/features/account/settings.dart';
import 'package:oam_delivery/features/account/sign_in.dart';
import 'package:oam_delivery/features/places/address_sheet.dart';
import 'package:oam_delivery/utils/device/haptics.dart';
import 'package:oam_delivery/utils/format.dart';
import 'package:oam_delivery/utils/theme/design_tokens.dart';

class AccountScreen extends StatelessWidget {
  const AccountScreen({super.key});

  @override
  Widget build(BuildContext context) => Obx(() {
    final me = Api.to.me.value;
    return AppPage(
      back: false,
      title: me?.name ?? 'Moi',
      actions: [
        if (me?.demo ?? false)
          Padding(
            padding: const EdgeInsets.only(right: 12),
            child: DemoTag(color: context.colors.onPlate),
          ),
      ],
      body: ListView(
        padding: const EdgeInsets.fromLTRB(Shape.page, 18, Shape.page, 28),
        children: [
          if (me == null)
            const _Welcome()
          else ...[
            Panel(
              child: Row(
                children: [
                  const Icon(IconsaxPlusLinear.call, size: 21),
                  const SizedBox(width: 12),
                  Expanded(child: Text(phone(me.phone), style: context.text.titleMedium)),
                  Named(
                    id: 'rename',
                    button: true,
                    child: IconButton(
                      tooltip: 'Changer mon nom',
                      onPressed: () => _rename(context, me),
                      icon: const Icon(IconsaxPlusLinear.user_edit, size: 21),
                    ),
                  ),
                ],
              ),
            ),
            if (me.role == Role.client) const _Addresses(),
          ],
          const SectionTitle('Affichage'),
          Obx(
            () => Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final (theme, label, icon) in [
                  (AppTheme.system, 'Comme le téléphone', IconsaxPlusLinear.mobile),
                  (AppTheme.light, 'Clair', IconsaxPlusLinear.sun_1),
                  (AppTheme.dark, 'Sombre', IconsaxPlusLinear.moon),
                  (AppTheme.black, 'Noir', IconsaxPlusLinear.battery_charging),
                ])
                  Pill(
                    id: 'theme-${theme.name}',
                    label: label,
                    icon: icon,
                    selected: Settings.to.theme.value == theme,
                    onTap: () {
                      Haptics.select();
                      Settings.to.choose(theme);
                    },
                  ),
              ],
            ),
          ),
          if (me?.role == Role.courier) ...[
            const SectionTitle('Voix'),
            Obx(
              () => MergeSemantics(
                child: Panel(
                  padding: const EdgeInsets.fromLTRB(16, 8, 10, 8),
                  child: Row(
                    children: [
                      Expanded(child: Text('Annoncer la route à voix haute', style: context.text.titleSmall)),
                      Switch(value: Voice.to.on.value, onChanged: (_) => Voice.to.toggle()),
                    ],
                  ),
                ),
              ),
            ),
          ],
          if (me != null) ...[
            const SizedBox(height: 26),
            Named(
              id: 'sign-out',
              button: true,
              child: OutlinedButton.icon(
                onPressed: () => _leave(context),
                icon: const Icon(IconsaxPlusLinear.logout, size: 20),
                label: const Text('Sortir de ce téléphone'),
              ),
            ),
          ],
          const SizedBox(height: 26),
          Text(
            'OAM-Delivery est un projet de démonstration, au code ouvert. Cartes, adresses et trajets : '
            'OpenAfricaMaps, sur les données d’OpenStreetMap.',
            style: context.text.bodySmall?.copyWith(color: context.scheme.onSurfaceVariant),
          ),
        ],
      ),
    );
  });

  Future<void> _rename(BuildContext context, Me me) async {
    final name = TextEditingController(text: me.name);
    final next = await openSheet<String>(
      context,
      title: 'Votre nom',
      builder: (context) => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          LabeledField(
            id: 'new-name',
            label: 'Nom et prénom',
            controller: name,
            kind: FieldKind.name,
            last: true,
          ),
          EnamelButton(
            id: 'save-name',
            label: 'Enregistrer',
            onPressed: () => Navigator.pop(context, name.text),
          ),
        ],
      ),
    );
    if (next == null || next.trim() == me.name) return;
    try {
      Api.to.me.value = Me.fromJson((await Api.to.patch('/me', {'name': next}))! as Json);
      if (context.mounted) tell(context, 'Nom changé.');
    } on Exception catch (error) {
      if (context.mounted) tell(context, '$error');
    }
  }

  Future<void> _leave(BuildContext context) async {
    final pending = Outbox.to.waiting.length;
    final sure = await openSheet<bool>(
      context,
      title: 'Sortir de ce téléphone\u00a0?',
      builder: (context) => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            pending > 0
                ? '${plural(pending, 'étape n’est pas encore partie', 'étapes ne sont pas encore parties')}. '
                      'Elles seront perdues.'
                : 'Vos commandes restent sur votre compte.',
            style: context.text.bodyLarge,
          ),
          const SizedBox(height: 18),
          EnamelButton(
            id: 'sign-out-confirm',
            label: 'Sortir',
            tone: pending > 0 ? Tone.danger : Tone.rim,
            onPressed: () => Navigator.pop(context, true),
          ),
          TextButton(onPressed: () => Navigator.pop(context), child: const Text('Rester')),
        ],
      ),
    );
    if (sure != true) return;
    await Outbox.to.clear();
    await Api.to.leave();
  }
}

class _Welcome extends StatelessWidget {
  const _Welcome();

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      const SizedBox(height: 6),
      const Center(child: MotifBasin('rice', size: 150)),
      const SizedBox(height: 22),
      Text('Le marché vient chez vous', textAlign: TextAlign.center, style: context.sign(27)),
      const SizedBox(height: 22),
      EnamelButton(
        id: 'open-sign-up',
        label: 'Ouvrir un compte',
        onPressed: () => go<void>(context, const SignInScreen(create: true)),
      ),
      const SizedBox(height: 10),
      Named(
        id: 'open-sign-in',
        button: true,
        child: OutlinedButton(
          onPressed: () => go<void>(context, const SignInScreen()),
          child: const Text('J’ai déjà un compte'),
        ),
      ),
      const SizedBox(height: 10),
      Named(
        id: 'open-courier',
        button: true,
        child: TextButton(
          onPressed: () => go<void>(context, const SignInScreen(create: true, courier: true)),
          child: const Text('J’ai une moto, je veux livrer'),
        ),
      ),
    ],
  );
}

class _Addresses extends StatelessWidget {
  const _Addresses();

  @override
  Widget build(BuildContext context) {
    final book = AddressBook.to;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        SectionTitle(
          'Mes adresses',
          trailing: Named(
            id: 'add-address',
            button: true,
            child: IconButton(
              tooltip: 'Ajouter une adresse',
              icon: Icon(IconsaxPlusLinear.location_add, color: context.scheme.primary),
              onPressed: () => addAddress(context),
            ),
          ),
        ),
        LoadView(
          book.load,
          bones: const RowBones(rows: 2, basin: 44),
          builder: (rows) => rows.isEmpty
              ? Text(
                  'Gardez votre maison ou votre bureau : une touche suffira pour commander.',
                  style: context.text.bodyMedium?.copyWith(color: context.scheme.onSurfaceVariant),
                )
              : Column(
                  children: [
                    for (final address in rows)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 8),
                        child: Panel(
                          padding: const EdgeInsets.fromLTRB(14, 10, 6, 10),
                          child: Row(
                            children: [
                              const MotifBasin('door', size: 44),
                              const SizedBox(width: 12),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(address.label, style: context.text.titleSmall),
                                    Text(
                                      address.place.around,
                                      style: context.text.bodySmall?.copyWith(
                                        color: context.scheme.onSurfaceVariant,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              IconButton(
                                tooltip: 'Effacer ${address.label}',
                                icon: Icon(
                                  IconsaxPlusLinear.trash,
                                  size: 20,
                                  color: context.scheme.onSurfaceVariant,
                                ),
                                onPressed: () async {
                                  try {
                                    await OrdersRepository.forgetAddress(address.id);
                                    await book.load();
                                    if (context.mounted) tell(context, 'Adresse effacée.');
                                  } on Exception catch (error) {
                                    if (context.mounted) tell(context, '$error');
                                  }
                                },
                              ),
                            ],
                          ),
                        ),
                      ),
                  ],
                ),
        ),
      ],
    );
  }
}
