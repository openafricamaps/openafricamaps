import 'dart:async';

import 'package:flutter/material.dart';
import 'package:pointer_interceptor/pointer_interceptor.dart';
import 'package:url_launcher/url_launcher.dart';

import 'client.dart';

typedef _Words = ({
  String title,
  String places,
  String borders,
  String all,
  String close,
});

const _Words _french = (
  title: 'Données et licences',
  places: 'Rues et lieux',
  borders: 'Limites administratives',
  all: 'Toutes les licences',
  close: 'Fermer',
);
const _Words _english = (
  title: 'Data and licences',
  places: 'Streets and places',
  borders: 'Administrative borders',
  all: 'All licences',
  close: 'Close',
);

/// The credits of the map: the OpenAfricaMaps icon and an "i". A tap opens a
/// window with the sources of the data: OpenStreetMap first, whose licence asks
/// to be named. The window also works without a network.
///
/// `OamMap` shows it. Use it alone only where your own widgets would cover the
/// one of the map: the licence of the data requires it.
class OamCredits extends StatelessWidget {
  const OamCredits({
    super.key,
    required this.client,
    this.dark = false,
    this.lang,
  });

  final OamClient client;
  final bool dark;

  /// Of the window: French, or else English. The one of the app by default.
  final String? lang;

  Color get _ink => dark ? const Color(0xFFEDE6E4) : const Color(0xFF241C19);

  _Words _words(BuildContext context) {
    final code =
        lang ??
        Localizations.maybeLocaleOf(context)?.languageCode ??
        WidgetsBinding.instance.platformDispatcher.locale.languageCode;
    return RegExp(r'^fr\b|^fr_', caseSensitive: false).hasMatch(code)
        ? _french
        : _english;
  }

  void _open(BuildContext context) {
    final words = _words(context);
    unawaited(
      showGeneralDialog<void>(
        context: context,
        barrierDismissible: true,
        barrierLabel: words.close,
        barrierColor: const Color(0x8016110F),
        transitionDuration: const Duration(milliseconds: 150),
        transitionBuilder: (_, animation, _, child) =>
            FadeTransition(opacity: animation, child: child),
        pageBuilder: (context, _, _) => _Window(
          words: words,
          legalUrl: client.legalUrl,
          dark: dark,
          ink: _ink,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final shape = BorderRadius.circular(15);
    return PointerInterceptor(
      child: Semantics(
        button: true,
        label: '© OpenStreetMap · OpenAfricaMaps — ${_words(context).title}',
        excludeSemantics: true,
        onTap: () => _open(context),
        child: Material(
          color: dark ? const Color(0xDB16110F) : const Color(0xE6FFFCF7),
          borderRadius: shape,
          child: InkWell(
            borderRadius: shape,
            onTap: () => _open(context),
            child: SizedBox(
              height: 30,
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 7),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  spacing: 5,
                  children: [
                    _Icon(18, ink: _ink, dark: dark),
                    CustomPaint(
                      size: const Size.square(15),
                      painter: _InfoPainter(_ink),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Where the data comes from.
class _Window extends StatelessWidget {
  const _Window({
    required this.words,
    required this.legalUrl,
    required this.dark,
    required this.ink,
  });

  final _Words words;
  final String legalUrl;
  final bool dark;
  final Color ink;

  @override
  Widget build(BuildContext context) {
    final surface = dark ? const Color(0xFF241C19) : const Color(0xFFFFFCF7);
    final line = dark ? const Color(0xFF40352F) : const Color(0xFFE6DED6);
    final label = TextStyle(
      fontSize: 13,
      color: dark ? const Color(0xFFC8BFB9) : const Color(0xFF6B6259),
    );
    void close() => Navigator.of(context).pop();

    Widget part(Widget child) => DecoratedBox(
      decoration: BoxDecoration(
        border: Border(top: BorderSide(color: line)),
      ),
      child: Padding(padding: const EdgeInsets.only(top: 12), child: child),
    );
    Widget source(String about, String name, String url) => part(
      Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(about, style: label),
          _Link(name, url, ink: ink),
        ],
      ),
    );

    // On the web, the element of the map would take the taps around the card.
    return PointerInterceptor(
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        excludeFromSemantics: true,
        onTap: close,
        child: SafeArea(
          minimum: const EdgeInsets.all(24),
          child: Center(
            child: GestureDetector(
              excludeFromSemantics: true,
              onTap: () {},
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 340),
                child: Semantics(
                  namesRoute: true,
                  explicitChildNodes: true,
                  label: words.title,
                  child: Material(
                    color: surface,
                    borderRadius: BorderRadius.circular(16),
                    clipBehavior: Clip.antiAlias,
                    child: SingleChildScrollView(
                      padding: const EdgeInsets.all(20),
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        spacing: 12,
                        children: [
                          Row(
                            spacing: 10,
                            children: [
                              _Icon(28, ink: ink, dark: dark),
                              Flexible(
                                child: Text(
                                  'OpenAfricaMaps',
                                  style: TextStyle(
                                    fontSize: 18,
                                    fontWeight: FontWeight.w600,
                                    color: ink,
                                  ),
                                ),
                              ),
                            ],
                          ),
                          source(
                            words.places,
                            '© OpenStreetMap contributors · ODbL 1.0',
                            'https://www.openstreetmap.org/copyright',
                          ),
                          source(
                            words.borders,
                            'OCHA COD-AB · CC BY-IGO',
                            'https://data.humdata.org/dashboards/cod',
                          ),
                          part(
                            Wrap(
                              alignment: WrapAlignment.spaceBetween,
                              crossAxisAlignment: WrapCrossAlignment.center,
                              spacing: 12,
                              children: [
                                _Link(words.all, legalUrl, ink: ink),
                                FilledButton(
                                  style: FilledButton.styleFrom(
                                    backgroundColor: ink,
                                    foregroundColor: surface,
                                  ),
                                  onPressed: close,
                                  child: Text(words.close),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _Link extends StatelessWidget {
  const _Link(this.text, this.url, {required this.ink});

  final String text;
  final String url;
  final Color ink;

  @override
  Widget build(BuildContext context) => Semantics(
    link: true,
    child: InkWell(
      onTap: () => unawaited(
        launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication),
      ),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 8),
        child: Text(
          text,
          style: TextStyle(
            fontSize: 15,
            color: ink,
            decoration: TextDecoration.underline,
            decorationColor: ink,
          ),
        ),
      ),
    ),
  );
}

/// An "i" in a circle. Drawn, since an app may not have the Material icons.
class _InfoPainter extends CustomPainter {
  const _InfoPainter(this.ink);

  final Color ink;

  @override
  void paint(Canvas canvas, Size size) {
    const center = Offset(7.5, 7.5);
    final line = Paint()
      ..color = ink
      ..style = PaintingStyle.stroke
      ..strokeCap = StrokeCap.round;
    canvas
      ..scale(size.width / 15)
      ..drawCircle(center, 6.85, line..strokeWidth = 1.3)
      ..drawCircle(const Offset(7.5, 4.6), 0.9, Paint()..color = ink)
      ..drawLine(
        const Offset(7.5, 7.2),
        const Offset(7.5, 10.8),
        line..strokeWidth = 1.5,
      );
  }

  @override
  bool shouldRepaint(_InfoPainter old) => old.ink != ink;
}

/// The OpenAfricaMaps icon.
class _Icon extends StatelessWidget {
  const _Icon(this.size, {required this.ink, required this.dark});

  final double size;
  final Color ink;
  final bool dark;

  @override
  Widget build(BuildContext context) => CustomPaint(
    size: Size.square(size),
    painter: _IconPainter(
      ink,
      dark ? const Color(0xFFC96A4B) : const Color(0xFFC4502A),
    ),
  );
}

/// A frame, and a dot in its hole.
class _IconPainter extends CustomPainter {
  const _IconPainter(this.frame, this.dot);

  final Color frame;
  final Color dot;

  /// Rounded corners of the frame: start, control point and end of each curve.
  static const _corners = [
    [4.601, 0.894, 4.8, 0.8, 4.95, 0.962],
    [7.084, 3.275, 7.2, 3.4, 7.151, 3.564],
    [6.171, 6.86, 6.1, 7.1, 5.851, 7.072],
    [1.829, 6.625, 1.6, 6.6, 1.566, 6.372],
    [1.033, 2.82, 1.0, 2.6, 1.201, 2.505],
  ];

  @override
  void paint(Canvas canvas, Size size) {
    const center = Offset(4.5, 4.2);
    final path = Path()..fillType = PathFillType.evenOdd;
    for (final [startX, startY, x, y, endX, endY] in _corners) {
      startX == _corners.first.first
          ? path.moveTo(startX, startY)
          : path.lineTo(startX, startY);
      path.quadraticBezierTo(x, y, endX, endY);
    }
    path
      ..close()
      ..addOval(Rect.fromCircle(center: center, radius: 1.45));
    canvas
      ..scale(size.width / 7.45)
      ..translate(-0.3725, -0.2442)
      ..drawPath(path, Paint()..color = frame)
      ..drawCircle(center, 1.1, Paint()..color = dot);
  }

  @override
  bool shouldRepaint(_IconPainter old) => old.frame != frame || old.dot != dot;
}
