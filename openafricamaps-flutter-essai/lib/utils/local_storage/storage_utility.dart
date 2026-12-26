import 'package:get_storage/get_storage.dart';

/// Stockage local clé / valeur (GetStorage). `await GetStorage.init()` est appelé dans main().
/// Les clés sont dans `StorageKeys` (utils/constants/storage_keys.dart).
class AppLocalStorage {
  static final AppLocalStorage _instance = AppLocalStorage._internal();

  factory AppLocalStorage() => _instance;

  AppLocalStorage._internal();

  final GetStorage _storage = GetStorage();

  Future<void> saveData<T>(String key, T value) => _storage.write(key, value);

  T? readData<T>(String key) => _storage.read<T>(key);

  Future<void> removeData(String key) => _storage.remove(key);

  Future<void> clearAll() => _storage.erase();
}

// Exemple :
//   final storage = AppLocalStorage();
//   await storage.saveData(StorageKeys.onboardingDone, true);
//   final done = storage.readData<bool>(StorageKeys.onboardingDone) ?? false;
