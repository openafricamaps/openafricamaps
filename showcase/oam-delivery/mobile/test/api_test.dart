import 'package:flutter_test/flutter_test.dart';
import 'package:oam_delivery/data/models/models.dart';
import 'package:oam_delivery/data/services/api.dart';
import 'package:oam_delivery/data/services/session.dart';

import 'support/samples.dart' as samples;
import 'support/world.dart';

void main() {
  setUp(openStorage);

  Api open(FakeApi fake, [MemoryStore? store]) => Api(fake.client, store ?? MemoryStore());
  Future<void> settle() => Future<void>.delayed(const Duration(milliseconds: 20));

  test('dix demandes avec un jeton expiré ne le renouvellent qu’une fois', () async {
    final fake = FakeApi()
      ..on('POST /auth/refresh', (_) async {
        await settle();
        return session(client, access: 'neuf');
      })
      ..on('GET /orders', <Object?>[]);
    final api = open(fake);
    await api.enter(session(client, minutes: 0));
    await Future.wait([for (var i = 0; i < 10; i++) api.get('/orders')]);
    expect(fake.times('POST /auth/refresh'), 1);
    expect(fake.asked.where((one) => one.route == 'GET /orders').map((one) => one.token).toSet(), {
      'Bearer neuf',
    });
  });

  test('une connexion fermée ailleurs fait sortir la personne', () async {
    final fake = FakeApi()..on('POST /auth/refresh', const Refusal(401, 'SIGNED_OUT', 'Reconnectez-vous.'));
    final store = MemoryStore();
    final api = open(fake, store);
    await api.enter(session(client, minutes: 0));
    expect(await api.token(), isNull);
    expect(api.me.value, isNull);
    expect(store.kept, isNull);
  });

  test('une coupure pendant le renouvellement ne fait pas sortir', () async {
    final fake = FakeApi()..offline = true;
    final api = open(fake);
    await api.enter(session(client, minutes: 0));
    await expectLater(api.token(), throwsA(isA<OfflineException>()));
    expect(api.me.value, isNotNull);
  });

  test('sans réseau, la dernière lecture revient avec son heure', () async {
    final fake = FakeApi()..on('GET /shops', [samples.shop()]);
    final api = open(fake);
    Future<Reading<List<ShopCard>>> read() =>
        api.read('/shops', (json) => listOf(json, ShopCard.fromJson), query: {'q': 'riz', 'kind': null});
    final first = await read();
    await settle();
    fake.offline = true;
    final again = await read();
    expect(first.stale, isFalse);
    expect(again.stale, isTrue);
    expect(again.value.single.name, 'La Cuvette');
    expect(again.at.difference(first.at).inMilliseconds.abs(), lessThan(5));
    expect(api.reachable.value, isFalse);
  });

  test('un compte ne lit pas les réponses gardées pour un autre', () async {
    final fake = FakeApi()..on('GET /orders/active', [samples.order()]);
    final api = open(fake);
    await api.enter(session(client));
    await api.read('/orders/active', (json) => json);
    await settle();
    fake.offline = true;
    await api.enter(session(courier));
    await expectLater(api.read('/orders/active', (json) => json), throwsA(isA<OfflineException>()));
  });

  test('un refus garde le message et le champ écrits par le serveur', () async {
    final fake = FakeApi()
      ..on('POST /auth/register', const Refusal(400, 'INVALID_INPUT', 'Numéro incomplet.', 'phone'));
    await expectLater(
      open(fake).post('/auth/register', {}),
      throwsA(
        isA<ApiException>()
            .having((error) => error.message, 'message', 'Numéro incomplet.')
            .having((error) => error.field, 'champ', 'phone'),
      ),
    );
  });

  test('un coffre rend la connexion au redémarrage', () async {
    final fake = FakeApi(), store = MemoryStore();
    await open(fake, store).enter(session(client));
    final again = open(fake, store);
    await again.restore();
    expect(again.me.value!.name, 'Awa Traoré');
    expect(await again.token(), 'jeton');
    expect(store.kept, isA<KeptSession>());
  });
}
