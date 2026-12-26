import 'package:flutter/material.dart';
import 'package:get/get.dart';
import 'package:intl/intl.dart';

/// Fonctions utilitaires génériques. Aucune couleur ici : elles viennent du thème (`context.scheme`, `context.colors`).
/// Messages à l'utilisateur : `AppLoaders` · confirmation : `confirmDialog` (common/widgets/adaptive_platform.dart).
class AppHelperFunctions {
  AppHelperFunctions._();

  static String truncateText(String text, int maxLength) {
    if (text.length <= maxLength) return text;
    return '${text.substring(0, maxLength)}...';
  }

  static bool isDarkMode(BuildContext context) => Theme.of(context).brightness == Brightness.dark;

  static Size screenSize() => MediaQuery.sizeOf(Get.context!);

  static double screenHeight() => MediaQuery.sizeOf(Get.context!).height;

  static double screenWidth() => MediaQuery.sizeOf(Get.context!).width;

  static String getFormattedDate(DateTime date, {String format = 'dd MMM yyyy'}) {
    return DateFormat(format).format(date);
  }

  static List<T> removeDuplicates<T>(List<T> list) => list.toSet().toList();

  static List<Widget> wrapWidgets(List<Widget> widgets, int rowSize) {
    final wrappedList = <Widget>[];
    for (var i = 0; i < widgets.length; i += rowSize) {
      final end = i + rowSize > widgets.length ? widgets.length : i + rowSize;
      wrappedList.add(Row(children: widgets.sublist(i, end)));
    }
    return wrappedList;
  }
}
