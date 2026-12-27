import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:get/get.dart';
import 'package:oam_delivery/features/account/settings.dart';
import 'package:oam_delivery/features/courier/offer_layer.dart';
import 'package:oam_delivery/features/shell.dart';
import 'package:oam_delivery/utils/theme/design_tokens.dart';

class DeliveryApp extends StatelessWidget {
  const DeliveryApp({super.key});

  @override
  Widget build(BuildContext context) => Obx(
    () => GetMaterialApp(
      title: 'OAM-Delivery',
      debugShowCheckedModeBanner: false,
      theme: themeOf(AppTheme.light),
      darkTheme: Settings.to.dark,
      themeMode: Settings.to.mode,
      locale: const Locale('fr'),
      supportedLocales: const [Locale('fr')],
      localizationsDelegates: GlobalMaterialLocalizations.delegates,
      builder: (context, child) => OfferLayer(child: child!),
      home: const Shell(),
    ),
  );
}
