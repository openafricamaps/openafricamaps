import 'package:flutter/material.dart';
import 'package:openafricamaps_mobile/utils/constants/enums.dart';
import 'package:openafricamaps_mobile/utils/constants/storage_keys.dart';
import 'package:openafricamaps_mobile/utils/device/haptics.dart';
import 'package:openafricamaps_mobile/utils/local_storage/storage_utility.dart';
import 'package:openafricamaps_mobile/utils/theme/app_themes.dart';
import 'package:get/get.dart';

/// Réglages globaux : thème (automatique, clair, sombre, black), vibrations et voix. Créé dans main(), vit toute la session.
class SettingsController extends GetxController {
  static SettingsController get instance => Get.find();

  final AppLocalStorage _storage = AppLocalStorage();

  final Map<String, ThemeData> _themes = appThemes();

  final Rx<AppThemeChoice> themeChoice = AppThemeChoice.system.obs;
  final RxBool hapticsEnabled = true.obs;
  final RxBool voiceEnabled = true.obs;

  @override
  void onInit() {
    super.onInit();
    final saved = _storage.readData<String>(StorageKeys.themeChoice);
    themeChoice.value = AppThemeChoice.values.firstWhere((c) => c.name == saved, orElse: () => AppThemeChoice.system);
    hapticsEnabled.value = _storage.readData<bool>(StorageKeys.hapticsEnabled) ?? true;
    Haptics.enabled = hapticsEnabled.value;
    voiceEnabled.value = _storage.readData<bool>(StorageKeys.voiceEnabled) ?? true;
  }

  ThemeData get lightTheme => _themes['clair']!;

  /// « Black » remplace le thème sombre (fond #000) ; les deux utilisent themeMode = dark.
  ThemeData get darkTheme => themeChoice.value == AppThemeChoice.black ? _themes['black']! : _themes['sombre']!;

  ThemeMode get themeMode => switch (themeChoice.value) {
        AppThemeChoice.system => ThemeMode.system,
        AppThemeChoice.clair => ThemeMode.light,
        AppThemeChoice.sombre || AppThemeChoice.black => ThemeMode.dark,
      };

  void setTheme(AppThemeChoice choice) {
    Haptics.select();
    themeChoice.value = choice;
    _storage.saveData(StorageKeys.themeChoice, choice.name);
  }

  void setHaptics(bool enabled) {
    hapticsEnabled.value = enabled;
    Haptics.enabled = enabled;
    _storage.saveData(StorageKeys.hapticsEnabled, enabled);
    Haptics.light(); // ne vibre que si l'option vient d'être activée
  }

  void setVoice(bool enabled) {
    Haptics.select();
    voiceEnabled.value = enabled;
    _storage.saveData(StorageKeys.voiceEnabled, enabled);
  }
}
