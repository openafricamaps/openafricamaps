import 'package:logger/logger.dart';
import 'package:wakelock_plus/wakelock_plus.dart';

/// Empêche l'écran de s'éteindre pendant le guidage : le conducteur ne touche pas son téléphone.
class ScreenService {
  Future<void> stayOn(bool on) async {
    try {
      await WakelockPlus.toggle(enable: on);
    } on Object catch (error) {
      Logger().w('Écran impossible à garder allumé', error: error);
    }
  }
}
