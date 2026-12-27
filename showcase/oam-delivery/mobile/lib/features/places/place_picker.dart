import 'dart:async';

import 'package:flutter/material.dart';
import 'package:iconsax_plus/iconsax_plus.dart';
import 'package:oam_delivery/common/widgets/app_page.dart';
import 'package:oam_delivery/common/widgets/delivery_map.dart';
import 'package:oam_delivery/common/widgets/enamel.dart';
import 'package:oam_delivery/common/widgets/fields.dart';
import 'package:oam_delivery/common/widgets/states.dart';
import 'package:oam_delivery/data/models/models.dart';
import 'package:oam_delivery/data/repositories/orders.dart';
import 'package:oam_delivery/data/repositories/places.dart';
import 'package:oam_delivery/data/services/gps.dart';
import 'package:oam_delivery/utils/device/haptics.dart';
import 'package:oam_delivery/utils/theme/design_tokens.dart';
import 'package:openafricamaps/openafricamaps.dart' show GeoPoint, OamMapController;

const bamako = GeoPoint(12.6392, -8.0029);

/// Un lieu, comme on le dit ici : on cherche un repère, on touche la carte, on
/// ajoute une phrase pour le livreur.
class PlacePicker extends StatefulWidget {
  const PlacePicker({super.key, required this.title, this.start});
  final String title;
  final GeoPoint? start;
  @override
  State<PlacePicker> createState() => _PlacePickerState();
}

class _PlacePickerState extends State<PlacePicker> {
  final _text = TextEditingController();
  final _note = TextEditingController();
  final _focus = FocusNode();
  OamMapController? _map;
  Timer? _typing;
  int _turn = 0;

  List<Found>? _found;
  bool _searching = false, _naming = false;
  GeoPoint? _point;
  Place? _place;
  String? _failure;

  @override
  void dispose() {
    _typing?.cancel();
    _text.dispose();
    _note.dispose();
    _focus.dispose();
    super.dispose();
  }

  void _type(String text) {
    _typing?.cancel();
    if (text.trim().length < 2) {
      return setState(() {
        _turn++;
        _found = null;
        _searching = false;
      });
    }
    setState(() => _searching = true);
    _typing = Timer(const Duration(milliseconds: 300), () => _search(text.trim()));
  }

  Future<void> _search(String text) async {
    final turn = ++_turn;
    try {
      final found = await PlacesRepository.to.find(text, _point ?? widget.start ?? bamako);
      if (!mounted || turn != _turn) return;
      setState(() {
        _found = found;
        _failure = null;
      });
    } on Exception catch (error) {
      if (mounted && turn == _turn) setState(() => _failure = '$error');
    } finally {
      if (mounted && turn == _turn) setState(() => _searching = false);
    }
  }

  Future<void> _pick(GeoPoint point, {String? name, bool move = false}) async {
    _focus.unfocus();
    unawaited(Haptics.select());
    final turn = ++_turn;
    setState(() {
      _point = point;
      _place = null;
      _found = null;
      _failure = null;
      _searching = false;
      _naming = true;
    });
    if (move) unawaited(_map?.moveTo(point, zoom: 16));
    try {
      final place = await PlacesRepository.to.describe(point, name: name);
      if (mounted && turn == _turn) setState(() => _place = place);
    } on Exception catch (error) {
      if (mounted && turn == _turn) setState(() => _failure = '$error');
    } finally {
      if (mounted && turn == _turn) setState(() => _naming = false);
    }
  }

  Future<void> _here() async {
    try {
      await _pick(await Gps.to.here(), move: true);
    } on GpsException catch (error) {
      if (!mounted) return;
      tell(
        context,
        error.message,
        action: error.settings ? 'Réglages' : null,
        onAction: error.settings ? Gps.to.openSettings : null,
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final point = _point;
    return Scaffold(
      body: Stack(
        children: [
          Positioned.fill(
            child: DeliveryMap(
              label: 'Carte. Touchez un endroit pour le choisir.',
              center: widget.start ?? bamako,
              zoom: 12.5,
              marks: [if (point != null) MapMark(id: 'pick', point: point, motif: 'door', size: 52)],
              onReady: (map) => _map = map,
              onPick: _pick,
              creditsPadding: const EdgeInsets.fromLTRB(12, 0, 0, 250),
            ),
          ),
          SafeArea(
            child: Column(
              children: [
                OnMap(
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(8, 8, 8, 0),
                    child: Plate(
                      padding: const EdgeInsets.fromLTRB(8, 8, 14, 14),
                      child: Column(
                        children: [
                          Row(
                            children: [
                              const AppBackButton(),
                              Expanded(
                                child: Text(
                                  widget.title,
                                  style: context.sign(20, color: context.colors.onPlate),
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 4),
                          Padding(
                            padding: const EdgeInsets.only(left: 6),
                            child: Semantics(
                              identifier: 'place-search',
                              label: 'Chercher un lieu',
                              child: TextField(
                                controller: _text,
                                focusNode: _focus,
                                onChanged: _type,
                                textInputAction: TextInputAction.search,
                                style: context.text.bodyLarge,
                                decoration: InputDecoration(
                                  hintText: 'Un quartier, une mosquée, une station…',
                                  prefixIcon: const Icon(IconsaxPlusLinear.search_normal_1, size: 21),
                                  suffixIcon: _searching
                                      ? Padding(
                                          padding: const EdgeInsets.only(right: 12),
                                          child: Dots(color: context.scheme.primary),
                                        )
                                      : null,
                                  suffixIconConstraints: const BoxConstraints(minWidth: 24),
                                ),
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
                if (_found case final found?)
                  OnMap(
                    child: Padding(
                      padding: const EdgeInsets.fromLTRB(8, 6, 8, 0),
                      child: Panel(
                        padding: const EdgeInsets.symmetric(vertical: 6),
                        child: found.isEmpty
                            ? const Padding(
                                padding: EdgeInsets.all(14),
                                child: Text('Rien sous ce nom. Touchez plutôt l’endroit sur la carte.'),
                              )
                            : Column(
                                children: [
                                  for (final (index, place) in found.indexed)
                                    Named(
                                      id: 'place-result-$index',
                                      button: true,
                                      child: ListTile(
                                        title: Text(place.name, style: context.text.titleSmall),
                                        subtitle: place.detail.isEmpty
                                            ? null
                                            : Text(place.detail, style: context.text.bodySmall),
                                        leading: Icon(
                                          IconsaxPlusLinear.location,
                                          color: context.scheme.primary,
                                        ),
                                        onTap: () => _pick(place.point, name: place.name, move: true),
                                      ),
                                    ),
                                ],
                              ),
                      ),
                    ),
                  ),
                const Spacer(),
                Align(
                  alignment: Alignment.centerRight,
                  child: OnMap(
                    child: Padding(
                      padding: const EdgeInsets.all(12),
                      child: Named(
                        id: 'pick-here',
                        button: true,
                        child: IconButton(
                          tooltip: 'Là où je suis',
                          onPressed: _here,
                          style: IconButton.styleFrom(
                            backgroundColor: context.scheme.surfaceContainer,
                            foregroundColor: context.scheme.primary,
                            fixedSize: const Size(54, 54),
                          ),
                          icon: const Icon(IconsaxPlusLinear.gps),
                        ),
                      ),
                    ),
                  ),
                ),
                OnMap(child: _bottom(context)),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _bottom(BuildContext context) {
    final place = _place;
    return Container(
      width: double.infinity,
      constraints: const BoxConstraints(maxWidth: 640),
      margin: const EdgeInsets.fromLTRB(8, 0, 8, 8),
      padding: const EdgeInsets.fromLTRB(18, 16, 18, 14),
      decoration: BoxDecoration(
        color: context.scheme.surface,
        borderRadius: BorderRadius.circular(Shape.plate),
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (_failure != null)
            Text(_failure!, style: context.text.bodyMedium?.copyWith(color: context.scheme.error))
          else if (place != null) ...[
            Semantics(
              identifier: 'picked-place',
              child: Text(place.label, style: context.sign(20)),
            ),
            if (place.detail.isNotEmpty)
              Padding(
                padding: const EdgeInsets.only(top: 4),
                child: Text(
                  place.detail,
                  style: context.text.bodyMedium?.copyWith(color: context.scheme.onSurfaceVariant),
                ),
              ),
            const SizedBox(height: 14),
            LabeledField(
              id: 'place-note',
              label: 'Pour le livreur (facultatif)',
              hint: 'Portail bleu, demander Awa au kiosque',
              controller: _note,
              maxLength: 200,
              last: true,
            ),
          ] else if (_naming)
            const Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [Bone(width: 170, height: 22), SizedBox(height: 10), Bone(width: 240, height: 15)],
            )
          else
            Text('Touchez la carte à l’endroit exact.', style: context.text.titleMedium),
          const SizedBox(height: 14),
          EnamelButton(
            id: 'place-confirm',
            label: 'Choisir ce lieu',
            onPressed: place == null ? null : () => Navigator.pop(context, Spot(place).withNote(_note.text)),
          ),
        ],
      ),
    );
  }
}
