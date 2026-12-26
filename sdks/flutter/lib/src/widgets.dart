import 'dart:async';

import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:pointer_interceptor/pointer_interceptor.dart';

import 'client.dart';
import 'models.dart';

/// What the user picks in an [OamSearchField].
@immutable
class OamSuggestion {
  const OamSuggestion({
    required this.name,
    required this.point,
    this.id,
    this.detail,
  });

  final String? id;
  final String name;

  /// Tells apart places of the same name: "Hamdallaye, Bamako".
  final String? detail;
  final GeoPoint point;

  String get label =>
      detail == null || detail!.isEmpty ? name : '$name, $detail';
}

/// A text field that suggests addresses and places while the user types.
///
/// It follows the theme of your app; [decoration] changes the rest.
class OamSearchField extends StatefulWidget {
  const OamSearchField({
    super.key,
    required this.client,
    required this.onSelected,
    this.near,
    this.country,
    this.lang,
    this.worldwide,
    this.limit = 6,
    this.minChars = 3,
    this.debounce = const Duration(milliseconds: 250),
    this.decoration = const InputDecoration(prefixIcon: Icon(Icons.search)),
    this.fallback,
    this.onError,
  });

  final OamClient client;
  final ValueChanged<OamSuggestion> onSelected;

  /// Closer results first.
  final GeoPoint? near;
  final String? country;
  final String? lang;

  /// Also search outside the default country.
  final bool? worldwide;
  final int limit;
  final int minChars;
  final Duration debounce;
  final InputDecoration decoration;

  /// Answers when the API cannot be reached: `OfflineArea.suggest`.
  final List<OamSuggestion> Function(String text, GeoPoint? near)? fallback;

  /// Called when a search fails and there is no [fallback].
  final ValueChanged<Object>? onError;

  @override
  State<OamSearchField> createState() => _OamSearchFieldState();
}

class _OamSearchFieldState extends State<OamSearchField> {
  int _search = 0;
  List<OamSuggestion> _shown = const [];

  Future<List<OamSuggestion>> _suggest(TextEditingValue value) async {
    final text = value.text.trim();
    final search = ++_search;
    if (text.length < widget.minChars) return _shown = const [];
    await Future<void>.delayed(widget.debounce);
    if (!mounted || search != _search) return _shown;
    final found = await _find(text);
    return search == _search ? _shown = found : _shown;
  }

  Future<List<OamSuggestion>> _find(String text) async {
    try {
      final answer = await widget.client.autocomplete(
        text,
        country: widget.country,
        lang: widget.lang,
        near: widget.near,
        limit: widget.limit,
        worldwide: widget.worldwide,
      );
      return [
        for (final item in answer.data)
          // An area without a known centre cannot be shown on a map.
          if (item.location case final point?)
            OamSuggestion(
              id: item.id,
              name: item.name,
              detail: _detail(item),
              point: point,
            ),
      ];
    } on Exception catch (error) {
      final offline =
          error is TimeoutException || error is http.ClientException;
      if (offline && widget.fallback != null) {
        return widget.fallback!(text, widget.near);
      }
      if (mounted) widget.onError?.call(error);
      return const [];
    }
  }

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, box) => Autocomplete<OamSuggestion>(
      displayStringForOption: (option) => option.label,
      optionsBuilder: _suggest,
      onSelected: widget.onSelected,
      fieldViewBuilder: (_, controller, focus, submit) => TextField(
        controller: controller,
        focusNode: focus,
        decoration: widget.decoration,
        textInputAction: TextInputAction.search,
        onSubmitted: (_) => submit(),
      ),
      optionsViewBuilder: (context, select, options) => Align(
        alignment: AlignmentDirectional.topStart,
        child: PointerInterceptor(
          child: Padding(
            padding: const EdgeInsets.only(top: 4),
            child: Material(
              color: Theme.of(context).colorScheme.surfaceContainer,
              borderRadius: BorderRadius.circular(12),
              clipBehavior: Clip.antiAlias,
              child: ConstrainedBox(
                constraints: BoxConstraints(
                  maxWidth: box.maxWidth,
                  maxHeight: 320,
                ),
                child: ListView.builder(
                  padding: EdgeInsets.zero,
                  shrinkWrap: true,
                  itemCount: options.length,
                  itemBuilder: (context, index) {
                    final option = options.elementAt(index);
                    return ListTile(
                      dense: true,
                      selected:
                          AutocompleteHighlightedOption.of(context) == index,
                      title: Text(option.name),
                      subtitle: option.detail == null
                          ? null
                          : Text(option.detail!, maxLines: 1),
                      onTap: () => select(option),
                    );
                  },
                ),
              ),
            ),
          ),
        ),
      ),
    ),
  );
}

/// "Rue 14, Hamdallaye, Bamako" without its first name.
String? _detail(GeocodeResult item) {
  final label = item.displayName;
  if (label == null || !label.startsWith(item.name)) return label;
  final rest = label
      .substring(item.name.length)
      .replaceFirst(RegExp(r'^[,\s]+'), '');
  return rest.isEmpty ? null : rest;
}

/// A list of places: name, category or address, distance, open or closed.
class OamPlacesList extends StatelessWidget {
  const OamPlacesList({
    super.key,
    required this.places,
    this.onTap,
    this.openLabel = 'Open',
    this.closedLabel = 'Closed',
    this.shrinkWrap = false,
    this.controller,
    this.padding,
  });

  final List<Place> places;
  final ValueChanged<Place>? onTap;

  /// Shown only when the opening hours are known.
  final String openLabel;
  final String closedLabel;

  /// Set it to true inside another scrolling widget.
  final bool shrinkWrap;
  final ScrollController? controller;
  final EdgeInsetsGeometry? padding;

  @override
  Widget build(BuildContext context) => ListView.separated(
    controller: controller,
    padding: padding,
    shrinkWrap: shrinkWrap,
    physics: shrinkWrap ? const NeverScrollableScrollPhysics() : null,
    itemCount: places.length,
    separatorBuilder: (_, _) => const Divider(height: 1),
    itemBuilder: (context, index) {
      final place = places[index];
      final details = [
        ?place.category?.name,
        ?(place.address ?? place.locality?.name),
        if (place.isOpenNow case final open?) open ? openLabel : closedLabel,
      ];
      return ListTile(
        title: Text(place.name),
        subtitle: details.isEmpty ? null : Text(details.join(' · ')),
        trailing: place.distanceMeters == null
            ? null
            : Text(formatDistance(place.distanceMeters!)),
        onTap: onTap == null ? null : () => onTap!(place),
      );
    },
  );
}

/// "80 m", "1.2 km", "34 km".
String formatDistance(double meters) => switch (meters) {
  < 995 => '${(meters / 10).round() * 10} m',
  < 9950 => '${(meters / 1000).toStringAsFixed(1)} km',
  _ => '${(meters / 1000).round()} km',
};
