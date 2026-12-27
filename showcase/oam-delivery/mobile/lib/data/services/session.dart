import 'dart:convert';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:oam_delivery/data/models/models.dart';

class Tokens {
  const Tokens(this.access, this.refresh, this.expiresAt);
  Tokens.fromJson(Json json)
    : access = json['accessToken'] as String,
      refresh = json['refreshToken'] as String,
      expiresAt = DateTime.fromMillisecondsSinceEpoch(json['accessExpiresAt'] as int);
  final String access, refresh;
  final DateTime expiresAt;
  Json toJson() => {
    'accessToken': access,
    'refreshToken': refresh,
    'accessExpiresAt': expiresAt.millisecondsSinceEpoch,
  };
}

typedef KeptSession = ({Me user, Tokens tokens});

/// Où dorment les jetons. En mémoire dans les tests.
abstract interface class SessionStore {
  Future<KeptSession?> read();
  Future<void> write(KeptSession session);
  Future<void> clear();
}

/// Le coffre du téléphone : Keystore sur Android, Trousseau sur iOS.
class SecureSessionStore implements SessionStore {
  const SecureSessionStore();
  static const _key = 'session';
  static const _safe = FlutterSecureStorage();

  @override
  Future<KeptSession?> read() async {
    try {
      final text = await _safe.read(key: _key);
      if (text == null) return null;
      final json = jsonDecode(text) as Json;
      return (user: Me.fromJson(json['user'] as Json), tokens: Tokens.fromJson(json));
    } on Object {
      // Un coffre rendu illisible par une restauration du téléphone : on se reconnecte.
      await clear();
      return null;
    }
  }

  @override
  Future<void> write(KeptSession session) =>
      _safe.write(key: _key, value: jsonEncode({...session.tokens.toJson(), 'user': session.user.toJson()}));

  @override
  Future<void> clear() => _safe.delete(key: _key);
}
