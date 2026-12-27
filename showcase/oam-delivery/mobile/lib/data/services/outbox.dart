import 'dart:async';
import 'dart:convert';

import 'package:get/get.dart';
import 'package:get_storage/get_storage.dart';
import 'package:oam_delivery/data/models/models.dart';
import 'package:oam_delivery/data/repositories/orders.dart';
import 'package:oam_delivery/data/services/api.dart';

/// Une étape faite sur le terrain : « j'ai pris la commande », « remise avec ce code ».
class FieldStep {
  const FieldStep({required this.orderId, required this.action, required this.label, this.body});
  FieldStep.fromJson(Json json)
    : orderId = json['orderId'] as String,
      action = json['action'] as String,
      label = json['label'] as String,
      body = json['body'] as Json?;
  final String orderId, action, label;
  final Json? body;
  Json toJson() => {'orderId': orderId, 'action': action, 'label': label, 'body': body};
}

/// Les étapes d'un livreur sans réseau. Elles sont gardées sur le téléphone et
/// partent dans l'ordre dès que l'API répond. Le serveur accepte deux fois la
/// même étape : une réponse perdue ne bloque rien.
class Outbox extends GetxService {
  static Outbox get to => Get.find();
  static const _key = 'outbox';
  final GetStorage _box = GetStorage();

  final waiting = <FieldStep>[].obs;

  /// Une étape partie trop tard, que le serveur a refusée.
  final refused = Rxn<String>();
  bool _busy = false;

  @override
  void onInit() {
    super.onInit();
    final kept = _box.read<String>(_key);
    if (kept != null) waiting.assignAll(listOf(jsonDecode(kept), FieldStep.fromJson));
  }

  Future<void> _keep() => _box.write(_key, jsonEncode(waiting));

  /// Rend la tournée à jour, ou null si l'étape attend le réseau.
  Future<Tour?> run(FieldStep step) async {
    if (waiting.isEmpty) {
      try {
        return await CourierRepository.step(step.orderId, step.action, step.body);
      } on OfflineException {
        // Gardée juste après.
      }
    }
    waiting.add(step);
    await _keep();
    return null;
  }

  /// Rend la tournée après la dernière étape partie, ou null si rien n'est parti.
  Future<Tour?> flush() async {
    if (_busy || waiting.isEmpty) return null;
    _busy = true;
    Tour? tour;
    try {
      while (waiting.isNotEmpty) {
        final step = waiting.first;
        try {
          tour = await CourierRepository.step(step.orderId, step.action, step.body);
        } on ApiException catch (error) {
          // Une panne du serveur se retente ; un refus ne changera pas.
          if (error.status >= 500 || error.status == 429 || error.status == 401) break;
          refused.value = '${step.label} : ${error.message}';
        } on OfflineException {
          break;
        }
        waiting.removeAt(0);
        await _keep();
      }
    } finally {
      _busy = false;
    }
    return tour;
  }

  Future<void> clear() async {
    waiting.clear();
    await _box.remove(_key);
  }
}
