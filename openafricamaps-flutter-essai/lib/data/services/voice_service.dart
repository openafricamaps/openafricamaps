import 'package:flutter_tts/flutter_tts.dart';
import 'package:logger/logger.dart';

/// Voix du téléphone. Un téléphone sans voix française reste muet : le texte est toujours à l'écran.
class VoiceService {
  final FlutterTts _tts = FlutterTts();
  bool _ready = false;

  Future<void> say(String text) => _quietly(() async {
    if (!_ready) {
      await _tts.setLanguage('fr-FR');
      _ready = true;
    }
    await _tts.stop();
    await _tts.speak(text);
  });

  Future<void> stop() => _quietly(_tts.stop);

  Future<void> _quietly(Future<void> Function() action) async {
    try {
      await action();
    } on Object catch (error) {
      Logger().w('Voix indisponible', error: error);
    }
  }
}
