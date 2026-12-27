import 'package:flutter/material.dart';

Future<T?> go<T>(BuildContext context, Widget screen) =>
    Navigator.of(context).push<T>(MaterialPageRoute(builder: (_) => screen));

/// Un nom stable pour les parcours de test : « Riz au gras » devient `riz-au-gras`.
String slug(String text) {
  const from = 'àâäçéèêëîïôöùûüÿ', to = 'aaaceeeeiioouuuy';
  final plain = text.toLowerCase().split('').map((c) {
    final i = from.indexOf(c);
    return i < 0 ? c : to[i];
  }).join();
  return plain.replaceAll(RegExp('[^a-z0-9]+'), '-').replaceAll(RegExp(r'^-|-$'), '');
}
