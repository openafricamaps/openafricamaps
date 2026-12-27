import 'package:flutter/material.dart';
import 'package:get/get.dart';
import 'package:get_storage/get_storage.dart';
import 'package:oam_delivery/utils/theme/design_tokens.dart';

class Settings extends GetxService {
  static Settings get to => Get.find();
  final GetStorage _box = GetStorage();
  late final theme = (AppTheme.values.asNameMap()[_box.read<String>('theme')] ?? AppTheme.system).obs;

  void choose(AppTheme next) {
    theme.value = next;
    _box.write('theme', next.name);
  }

  ThemeMode get mode => switch (theme.value) {
    AppTheme.system => ThemeMode.system,
    AppTheme.light => ThemeMode.light,
    _ => ThemeMode.dark,
  };
  ThemeData get dark => themeOf(theme.value == AppTheme.black ? AppTheme.black : AppTheme.dark);
}
