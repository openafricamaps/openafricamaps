import 'package:flutter/material.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'package:get/get.dart';
import 'package:openafricamaps_mobile/features/splash/controllers/splash_controller.dart';
import 'package:openafricamaps_mobile/utils/constants/image_strings.dart';
import 'package:openafricamaps_mobile/utils/constants/text_strings.dart';
import 'package:openafricamaps_mobile/utils/theme/design_tokens.dart';

class SplashScreen extends GetView<SplashController> {
  const SplashScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final dark = context.scheme.brightness == Brightness.dark;
    return Scaffold(
      body: Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            SvgPicture.asset(dark ? AppImages.symbolDark : AppImages.symbol, height: 96),
            SizedBox(height: context.gap(16)),
            Text(AppTexts.appName, style: Theme.of(context).textTheme.titleLarge),
          ],
        ),
      ),
    );
  }
}
