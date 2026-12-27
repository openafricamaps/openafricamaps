import 'dart:async';
import 'dart:convert';

import 'package:get/get.dart';
import 'package:get_storage/get_storage.dart';
import 'package:http/http.dart' as http;
import 'package:oam_delivery/data/models/models.dart';
import 'package:oam_delivery/data/services/session.dart';
import 'package:oam_delivery/utils/config.dart';

/// L'API a répondu non. [message] est écrit pour la personne.
class ApiException implements Exception {
  const ApiException(this.status, this.code, this.message, [this.field]);
  final int status;
  final String code, message;
  final String? field;
  @override
  String toString() => message;
}

/// L'API n'a pas répondu : pas de réseau, ou un réseau trop faible.
class OfflineException implements Exception {
  const OfflineException();
  @override
  String toString() => 'Pas de réseau. Réessayez quand il revient.';
}

/// Une réponse, et le moment où elle a été lue. [stale] : elle vient du téléphone.
typedef Reading<T> = ({T value, DateTime at, bool stale});

class Api extends GetxService {
  Api(this._http, this._store, {GetStorage? cache}) : _cache = cache ?? GetStorage('cache');

  static Api get to => Get.find();

  final http.Client _http;
  final SessionStore _store;
  final GetStorage _cache;

  /// Faux dès qu'une demande reste sans réponse, vrai à la première qui passe.
  final reachable = true.obs;
  final me = Rxn<Me>();
  Tokens? _tokens;
  Future<bool>? _refreshing;

  static const _patience = Duration(seconds: 15);

  Future<Api> restore() async {
    final kept = await _store.read();
    if (kept != null) {
      _tokens = kept.tokens;
      me.value = kept.user;
    }
    return this;
  }

  // La connexion

  Future<void> enter(Json session) async {
    final tokens = Tokens.fromJson(session);
    final user = Me.fromJson(session['user'] as Json);
    _tokens = tokens;
    await _store.write((user: user, tokens: tokens));
    me.value = user;
  }

  Future<void> leave() async {
    final tokens = _tokens;
    _tokens = null;
    me.value = null;
    await Future.wait([_store.clear(), _cache.erase()]);
    if (tokens == null) return;
    try {
      await _send('POST', '/auth/logout', {'refreshToken': tokens.refresh}, null);
    } on Exception {
      // Le jeton s'éteindra seul : la personne est déjà sortie de ce téléphone.
    }
  }

  /// Un jeton valable, renouvelé s'il le faut. Null si la personne est sortie.
  Future<String?> token({bool force = false}) async {
    final tokens = _tokens;
    if (tokens == null) return null;
    final fresh = tokens.expiresAt.difference(DateTime.now()) > const Duration(seconds: 30);
    if ((fresh && !force) || await (_refreshing ??= _refresh())) return _tokens?.access;
    return null;
  }

  /// Une seule à la fois : deux échanges du même jeton fermeraient la connexion.
  Future<bool> _refresh() async {
    try {
      final answer = await _send('POST', '/auth/refresh', {'refreshToken': _tokens!.refresh}, null);
      await enter(answer! as Json);
      return true;
    } on ApiException catch (error) {
      if (error.status != 401) rethrow;
      _tokens = null;
      me.value = null;
      await _store.clear();
      return false;
    } finally {
      _refreshing = null;
    }
  }

  // Les demandes

  Future<Object?> get(String path, [Map<String, Object?> query = const {}]) =>
      _call('GET', _with(path, query));
  Future<Object?> post(String path, [Json? body]) => _call('POST', path, body ?? const {});
  Future<Object?> put(String path, Json body) => _call('PUT', path, body);
  Future<Object?> patch(String path, Json body) => _call('PATCH', path, body);
  Future<Object?> delete(String path) => _call('DELETE', path);

  /// Une lecture gardée : sans réseau, la dernière réponse revient avec sa date.
  Future<Reading<T>> read<T>(
    String path,
    T Function(Object? json) parse, {
    Map<String, Object?> query = const {},
  }) async {
    final at = _with(path, query);
    // Deux comptes sur le même téléphone ne lisent pas les réponses l'un de l'autre.
    final key = '${me.value?.id ?? '-'} $at';
    try {
      final json = await _call('GET', at);
      final now = DateTime.now();
      unawaited(_cache.write(key, {'at': now.millisecondsSinceEpoch, 'json': json}));
      return (value: parse(json), at: now, stale: false);
    } on OfflineException {
      final kept = _cache.read<Object>(key);
      if (kept is! Map) rethrow;
      // Relu depuis le disque, le JSON a perdu ses types : ce détour les lui rend.
      final json = jsonDecode(jsonEncode(kept['json'])) as Object?;
      return (value: parse(json), at: DateTime.fromMillisecondsSinceEpoch(kept['at'] as int), stale: true);
    }
  }

  String _with(String path, Map<String, Object?> query) {
    final asked = {
      for (final MapEntry(:key, :value) in query.entries)
        if (value != null) key: '$value',
    };
    return asked.isEmpty ? path : '$path?${Uri(queryParameters: asked).query}';
  }

  Future<Object?> _call(String method, String path, [Json? body]) async {
    final access = await token();
    try {
      return await _send(method, path, body, access);
    } on ApiException catch (error) {
      if (error.status != 401 || access == null) rethrow;
      final again = await token(force: true);
      if (again == null) rethrow;
      return _send(method, path, body, again);
    }
  }

  Future<Object?> _send(String method, String path, Json? body, String? access) async {
    final request = http.Request(method, Uri.parse('${Config.apiUrl}$path'));
    if (access != null) request.headers['authorization'] = 'Bearer $access';
    if (body != null) {
      request.headers['content-type'] = 'application/json';
      request.body = jsonEncode(body);
    }
    final http.Response answer;
    try {
      answer = await http.Response.fromStream(await _http.send(request)).timeout(_patience);
    } on TimeoutException {
      reachable.value = false;
      throw const OfflineException();
    } on Exception {
      // `ClientException`, `SocketException`, `HandshakeException` : aucun n'a atteint l'API.
      reachable.value = false;
      throw const OfflineException();
    }
    reachable.value = true;
    final Object? json;
    try {
      json = answer.bodyBytes.isEmpty ? null : jsonDecode(utf8.decode(answer.bodyBytes)) as Object?;
    } on FormatException {
      // Un portail Wi-Fi répond avec sa propre page.
      throw const OfflineException();
    }
    if (answer.statusCode < 400) return json;
    final failure = json is Json ? json : const <String, dynamic>{};
    throw ApiException(
      answer.statusCode,
      failure['code'] as String? ?? 'UNKNOWN',
      failure['message'] as String? ?? 'Le service a un problème. Réessayez dans un instant.',
      failure['field'] as String?,
    );
  }
}
