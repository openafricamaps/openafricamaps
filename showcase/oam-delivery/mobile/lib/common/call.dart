import 'package:flutter/material.dart';
import 'package:iconsax_plus/iconsax_plus.dart';
import 'package:oam_delivery/common/widgets/enamel.dart';
import 'package:oam_delivery/common/widgets/states.dart';
import 'package:oam_delivery/utils/format.dart';
import 'package:oam_delivery/utils/theme/design_tokens.dart';
import 'package:url_launcher/url_launcher.dart';

/// Appeler, dans l'application Téléphone. Le numéro s'ouvre, l'appel reste à faire.
class CallButton extends StatelessWidget {
  const CallButton({super.key, required this.name, required this.number, this.onPlate = false});
  final String name, number;
  final bool onPlate;

  @override
  Widget build(BuildContext context) => Named(
    id: 'call-${number.replaceAll('+', '')}',
    button: true,
    child: IconButton(
      tooltip: 'Appeler $name, ${phone(number)}',
      style: IconButton.styleFrom(
        fixedSize: const Size(52, 52),
        backgroundColor: onPlate ? context.colors.plateDeep : context.colors.leafSoft,
        foregroundColor: onPlate ? context.colors.onPlate : context.colors.leaf,
      ),
      icon: const Icon(IconsaxPlusLinear.call),
      onPressed: () async {
        final opened = await launchUrl(Uri(scheme: 'tel', path: number));
        if (!opened && context.mounted) tell(context, '$name : ${phone(number)}');
      },
    ),
  );
}
