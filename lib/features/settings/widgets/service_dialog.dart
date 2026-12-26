import 'package:flutter/material.dart';
import 'package:get/get.dart';
import 'package:openafricamaps_mobile/common/widgets/forms.dart';
import 'package:openafricamaps_mobile/data/repositories/maps_repository.dart';
import 'package:openafricamaps_mobile/routes/app_routes.dart';
import 'package:openafricamaps_mobile/utils/constants/text_strings.dart';

/// Change l'adresse du service. Rien n'est enregistré tant que le service n'a pas répondu.
class ServiceDialog extends StatefulWidget {
  const ServiceDialog({super.key});

  @override
  State<ServiceDialog> createState() => _ServiceDialogState();
}

class _ServiceDialogState extends State<ServiceDialog> {
  final MapsRepository _maps = Get.find();
  late final TextEditingController _address = TextEditingController(text: _maps.address);
  bool _busy = false;
  bool _silent = false;

  @override
  void dispose() {
    _address.dispose();
    super.dispose();
  }

  Future<void> _connect() async {
    if (_busy) return;
    setState(() {
      _busy = true;
      _silent = false;
    });
    try {
      await _maps.connect(_address.text);
      // La carte déjà ouverte garde l'ancien service : on repart du début.
      if (mounted) await Get.offAllNamed<void>(AppRoutes.splash);
    } on Object {
      if (mounted) {
        setState(() {
          _busy = false;
          _silent = true;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return AlertDialog(
      scrollable: true,
      title: const Text(AppTexts.serviceSection),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          AppTextField(
            kind: FieldKind.url,
            label: AppTexts.serviceAddress,
            helper: AppTexts.serviceHelper,
            controller: _address,
            onSubmitted: (_) => _connect(),
          ),
          if (_silent)
            Text(
              AppTexts.serviceSilent,
              style: theme.textTheme.bodyMedium?.copyWith(color: theme.colorScheme.error),
            ),
        ],
      ),
      actions: [
        TextButton(onPressed: () => Navigator.pop(context), child: const Text(AppTexts.cancel)),
        TextButton(
          onPressed: _busy ? null : _connect,
          child: _busy
              ? const SizedBox.square(dimension: 20, child: CircularProgressIndicator.adaptive(strokeWidth: 2))
              : const Text(AppTexts.connect),
        ),
      ],
    );
  }
}
