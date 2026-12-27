import 'dart:async';

import 'package:flutter/material.dart';
import 'package:get/get.dart';
import 'package:oam_delivery/common/widgets/basin.dart';
import 'package:oam_delivery/common/widgets/delivery_map.dart';
import 'package:oam_delivery/common/widgets/enamel.dart';
import 'package:oam_delivery/common/widgets/states.dart';
import 'package:oam_delivery/data/models/models.dart';
import 'package:oam_delivery/features/courier/board_screen.dart';
import 'package:oam_delivery/features/courier/courier_controller.dart';
import 'package:oam_delivery/utils/theme/design_tokens.dart';
import 'package:oam_delivery/utils/theme/motion.dart';

/// Une course proposée passe devant tout, même le guidage : le bord de la
/// cuvette s'éteint avec le temps qui reste.
class OfferLayer extends StatelessWidget {
  const OfferLayer({super.key, required this.child});
  final Widget child;

  @override
  Widget build(BuildContext context) => Stack(
    children: [
      child,
      Obx(() {
        final offer = CourierController.to.offers.firstOrNull;
        return Positioned(
          left: 8,
          right: 8,
          bottom: 8,
          child: SafeArea(
            child: Center(
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 560),
                child: AnimatedSwitcher(
                  duration: Motion.of(context, Motion.normal),
                  transitionBuilder: (child, animation) => SlideTransition(
                    position: Tween(
                      begin: const Offset(0, 1.1),
                      end: Offset.zero,
                    ).animate(CurvedAnimation(parent: animation, curve: Motion.curve)),
                    child: child,
                  ),
                  child: offer == null
                      ? const SizedBox.shrink()
                      : OfferCard(offer, key: ValueKey(offer.orderId)),
                ),
              ),
            ),
          ),
        );
      }),
    ],
  );
}

class OfferCard extends StatefulWidget {
  const OfferCard(this.offer, {super.key});
  final AvailableOrder offer;
  @override
  State<OfferCard> createState() => _OfferCardState();
}

class _OfferCardState extends State<OfferCard> {
  late final Timer _tick;
  late final Duration _whole;
  bool _busy = false;

  Duration get _left => (widget.offer.offeredUntil ?? DateTime.now()).difference(DateTime.now());

  @override
  void initState() {
    super.initState();
    _whole = _left;
    _tick = Timer.periodic(const Duration(seconds: 1), (_) {
      if (_left <= Duration.zero) {
        // Le serveur a déjà appelé quelqu'un d'autre ; elle reste dans « À prendre ».
        CourierController.to.offers.removeWhere((one) => one.orderId == widget.offer.orderId);
      } else {
        setState(() {});
      }
    });
  }

  @override
  void dispose() {
    _tick.cancel();
    super.dispose();
  }

  Future<void> _take() async {
    setState(() => _busy = true);
    try {
      await CourierController.to.take(widget.offer);
    } on Exception catch (error) {
      if (mounted) tell(context, '$error');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final left = _left.inSeconds.clamp(0, 999);
    return OnMap(
      child: Material(
        color: context.scheme.surface,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(Shape.sheet),
          side: BorderSide(color: context.colors.rim, width: 3),
        ),
        clipBehavior: Clip.antiAlias,
        child: Semantics(
          liveRegion: true,
          identifier: 'offer',
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 18, 16, 16),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                OfferFacts(
                  widget.offer,
                  leading: RimProgress(
                    share: _whole.inSeconds == 0 ? 0 : left / _whole.inSeconds,
                    size: 76,
                    color: left < 10 ? context.colors.clay : null,
                    child: Text('$left', style: context.code(32)),
                  ),
                ),
                const SizedBox(height: 16),
                Row(
                  children: [
                    EnamelButton(
                      id: 'offer-pass',
                      label: 'Passer',
                      tone: Tone.plain,
                      height: 62,
                      onPressed: _busy ? null : () => CourierController.to.pass(widget.offer),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: EnamelButton(
                        id: 'offer-take',
                        label: 'Prendre',
                        tone: Tone.leaf,
                        height: 62,
                        busy: _busy,
                        onPressed: _take,
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
