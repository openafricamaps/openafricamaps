import 'dart:async';

import 'package:get/get.dart';
import 'package:oam_delivery/data/models/models.dart';
import 'package:oam_delivery/data/services/api.dart';
import 'package:oam_delivery/utils/config.dart';
import 'package:socket_io_client/socket_io_client.dart' as io;

/// Ce que le serveur annonce sans qu'on demande.
sealed class LiveEvent {
  const LiveEvent();
}

class OrderChanged extends LiveEvent {
  const OrderChanged(this.order);
  final Order order;
}

class CourierMoved extends LiveEvent {
  const CourierMoved(this.orderId, this.position, this.eta);
  final String orderId;
  final Position position;
  final Eta? eta;
}

class Offered extends LiveEvent {
  const Offered(this.offer);
  final AvailableOrder offer;
}

class OfferClosed extends LiveEvent {
  const OfferClosed(this.orderId);
  final String orderId;
}

class TourChanged extends LiveEvent {
  const TourChanged(this.tour);
  final Tour tour;
}

/// La liaison est revenue : ce qui s'est passé entre-temps est à relire.
class CaughtUp extends LiveEvent {
  const CaughtUp();
}

class Live extends GetxService {
  static Live get to => Get.find();

  final _events = StreamController<LiveEvent>.broadcast();
  Stream<LiveEvent> get events => _events.stream;
  final connected = false.obs;
  io.Socket? _socket;
  Timer? _retry;
  bool _wanted = false;

  Future<void> open() async {
    _wanted = true;
    if (_socket != null) return;
    final socket = io.io(
      Config.apiUrl,
      io.OptionBuilder()
          .setTransports(['websocket'])
          .disableAutoConnect()
          .enableForceNew()
          // Demandé à chaque essai : le jeton a pu être renouvelé entre-temps.
          .setAuthFn((send) async {
            String? token;
            try {
              token = await Api.to.token();
            } on Exception {
              // Sans réseau, le serveur refusera, et l'essai suivant recommencera.
            }
            send({'token': token});
          })
          .setReconnectionDelay(1000)
          .setReconnectionDelayMax(8000)
          .build(),
    );
    _socket = socket;
    socket
      ..onConnect((_) {
        connected.value = true;
        Api.to.reachable.value = true;
        _events.add(const CaughtUp());
      })
      ..onDisconnect((reason) {
        connected.value = false;
        // Le serveur a fermé, jeton expiré : la bibliothèque ne revient pas seule.
        if (reason == 'io server disconnect') _again();
      })
      ..onConnectError((error) {
        connected.value = false;
        if ('$error'.contains('SIGNED_OUT')) _again();
      })
      ..on('order', (data) => _events.add(OrderChanged(Order.fromJson(data as Json))))
      ..on('position', (data) {
        final json = data as Json;
        _events.add(
          CourierMoved(
            json['orderId'] as String,
            Position.fromJson(json['position'] as Json),
            etaOf(json['eta']),
          ),
        );
      })
      ..on('offer', (data) => _events.add(Offered(AvailableOrder.fromJson(data as Json))))
      ..on('offer_closed', (data) => _events.add(OfferClosed((data as Json)['orderId'] as String)))
      ..on('tour', (data) => _events.add(TourChanged(Tour.fromJson(data as Json))))
      ..connect();
  }

  void _again() {
    _retry?.cancel();
    _retry = Timer(const Duration(seconds: 2), () async {
      if (!_wanted) return;
      try {
        if (await Api.to.token() == null) return close();
      } on Exception {
        // Toujours pas de réseau : l'essai part quand même, et reviendra ici.
      }
      _socket?.connect();
    });
  }

  /// Envoie des positions et attend l'accusé. Faux : à renvoyer autrement.
  Future<bool> sendPositions(Json batch) async {
    final socket = _socket;
    if (socket == null || !connected.value) return false;
    final answer = Completer<bool>();
    socket.emitWithAck(
      'positions',
      batch,
      ack: (Object? data) {
        if (!answer.isCompleted) answer.complete(data is Map && data['ok'] == true);
      },
    );
    return answer.future.timeout(const Duration(seconds: 5), onTimeout: () => false);
  }

  void close() {
    _wanted = false;
    _retry?.cancel();
    _socket?.dispose();
    _socket = null;
    connected.value = false;
  }

  @override
  void onClose() {
    close();
    _events.close();
    super.onClose();
  }
}
