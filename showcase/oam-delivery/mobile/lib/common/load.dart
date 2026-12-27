import 'package:get/get.dart';
import 'package:oam_delivery/data/services/api.dart';

/// Une lecture de l'API et tout ce qui peut lui arriver : en cours, lue,
/// relue depuis le téléphone, ou en échec.
class Load<T extends Object> {
  Load(this._read);
  final Future<Reading<T>> Function() _read;

  final value = Rxn<T>();
  final failure = Rxn<Exception>();

  /// Le moment de la dernière vraie lecture, si l'écran montre une copie.
  final staleSince = Rxn<DateTime>();
  int _turn = 0;

  Future<void> call() async {
    // Une réponse lente n'écrase pas celle d'une demande plus récente.
    final turn = ++_turn;
    failure.value = null;
    try {
      final (value: read, :at, :stale) = await _read();
      if (turn != _turn) return;
      staleSince.value = stale ? at : null;
      value.value = read;
    } on Exception catch (error) {
      if (turn == _turn) failure.value = error;
    }
  }

  /// Une nouvelle arrivée en direct.
  void set(T next) {
    _turn++;
    failure.value = null;
    staleSince.value = null;
    value.value = next;
  }

  void clear() {
    _turn++;
    failure.value = null;
    value.value = null;
  }
}
