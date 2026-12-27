import 'package:flutter_tts/flutter_tts.dart';
import 'package:get/get.dart';
import 'package:get_storage/get_storage.dart';

/// La voix du téléphone, pour les annonces de la route. Un bouton la coupe, et
/// ce choix est gardé.
class Voice extends GetxService {
  Voice({this._speaker});
  static Voice get to => Get.find();

  final GetStorage _box = GetStorage();
  FlutterTts? _speaker;
  final on = true.obs;

  @override
  void onInit() {
    super.onInit();
    on.value = _box.read<bool>('voice') ?? true;
  }

  Future<void> say(String text) async {
    if (!on.value) return;
    try {
      final speaker = _speaker ??= FlutterTts();
      await speaker.setLanguage('fr-FR');
      await speaker.stop();
      await speaker.speak(text);
    } on Exception {
      // Un téléphone sans voix française : l'annonce reste écrite à l'écran.
    }
  }

  void toggle() {
    on.toggle();
    _box.write('voice', on.value);
    if (!on.value) hush();
  }

  Future<void> hush() async {
    try {
      await _speaker?.stop();
    } on Exception {
      // Rien ne parlait.
    }
  }
}
