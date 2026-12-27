import 'dart:async';

import 'package:flutter/material.dart';
import 'package:pointer_interceptor/pointer_interceptor.dart';
import 'package:url_launcher/url_launcher.dart';

import 'client.dart';

/// The guideline of OpenStreetMap asks for five seconds, or a gesture.
enum _Shown {
  icon('', Duration.zero),
  short('© OpenStreetMap', Duration(seconds: 5)),
  licence(
    '© OpenStreetMap contributors (ODbL 1.0)\n'
    'openstreetmap.org/copyright\n'
    'OCHA COD-AB · OpenAfricaMaps',
    Duration(seconds: 10),
  );

  const _Shown(this.text, this.duration);

  final String text;
  final Duration duration;
}

/// The credits of the map: the OpenAfricaMaps icon and "© OpenStreetMap". The
/// text goes away after five seconds; the icon stays, and a tap opens the
/// licences and every data source.
///
/// `OamMap` shows it. Use it alone only where your own widgets would cover the
/// one of the map: the licence of the data requires it.
/// https://osmfoundation.org/wiki/Licence/Attribution_Guidelines
class OamCredits extends StatefulWidget {
  const OamCredits({
    super.key,
    required this.client,
    this.dark = false,
    this.compact = false,
    this.offline = false,
  });

  final OamClient client;
  final bool dark;

  /// Set it to true after a gesture on the map: only the icon stays.
  final bool compact;

  /// For a map without a network: a tap first shows the licence here, since the
  /// page of the server may not open.
  final bool offline;

  @override
  State<OamCredits> createState() => _OamCreditsState();
}

class _OamCreditsState extends State<OamCredits> {
  late _Shown _shown;
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    _show(widget.compact ? _Shown.icon : _Shown.short);
  }

  @override
  void didUpdateWidget(OamCredits old) {
    super.didUpdateWidget(old);
    if (widget.compact && _shown == _Shown.short) _show(_Shown.icon);
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  void _show(_Shown shown) {
    _shown = shown;
    _timer?.cancel();
    if (shown == _Shown.icon) return;
    _timer = Timer(shown.duration, () => setState(() => _show(_Shown.icon)));
  }

  void _onTap() {
    if (widget.offline && _shown != _Shown.licence) {
      setState(() => _show(_Shown.licence));
      return;
    }
    unawaited(
      launchUrl(
        Uri.parse(widget.client.legalUrl),
        mode: LaunchMode.externalApplication,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final ink = widget.dark ? const Color(0xFFEDE6E4) : const Color(0xFF241C19);
    final shape = BorderRadius.circular(15);
    return PointerInterceptor(
      child: Semantics(
        link: true,
        label: _shown == _Shown.licence
            ? _shown.text
            : '© OpenStreetMap · OpenAfricaMaps',
        excludeSemantics: true,
        onTap: _onTap,
        child: Material(
          color: widget.dark
              ? const Color(0xDB16110F)
              : const Color(0xE6FFFCF7),
          borderRadius: shape,
          child: InkWell(
            borderRadius: shape,
            onTap: _onTap,
            child: ConstrainedBox(
              constraints: const BoxConstraints(minHeight: 30),
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 4),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    CustomPaint(
                      size: const Size.square(18),
                      painter: _Icon(
                        ink,
                        widget.dark
                            ? const Color(0xFFC96A4B)
                            : const Color(0xFFC4502A),
                      ),
                    ),
                    if (_shown != _Shown.icon)
                      Flexible(
                        child: Padding(
                          padding: const EdgeInsetsDirectional.only(
                            start: 5,
                            end: 4,
                          ),
                          child: Text(
                            _shown.text,
                            style: TextStyle(fontSize: 11, color: ink),
                          ),
                        ),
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

/// The OpenAfricaMaps icon: a frame, and a dot in its hole.
class _Icon extends CustomPainter {
  const _Icon(this.frame, this.dot);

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
  bool shouldRepaint(_Icon old) => old.frame != frame || old.dot != dot;
}
