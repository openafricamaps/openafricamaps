import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:iconsax_plus/iconsax_plus.dart';
import 'package:oam_delivery/common/widgets/enamel.dart';
import 'package:oam_delivery/common/widgets/states.dart';
import 'package:oam_delivery/utils/theme/design_tokens.dart';

class AppBackButton extends StatelessWidget {
  const AppBackButton({super.key, this.color});
  final Color? color;

  @override
  Widget build(BuildContext context) => Named(
    id: 'back',
    button: true,
    child: IconButton(
      tooltip: 'Retour',
      color: color ?? context.colors.onPlate,
      icon: const Icon(IconsaxPlusLinear.arrow_left_1),
      onPressed: () => Navigator.maybePop(context),
    ),
  );
}

/// Un écran : sa plaque en haut, l'état du réseau, son contenu, et une action
/// qui reste sous le pouce.
class AppPage extends StatelessWidget {
  const AppPage({
    super.key,
    this.title,
    this.header,
    required this.body,
    this.actions = const [],
    this.footer,
    this.staleSince,
    this.back = true,
  });
  final String? title;

  /// À la place du titre, dans la plaque.
  final Widget? header;
  final Widget body;
  final List<Widget> actions;
  final Widget? footer;
  final DateTime? staleSince;
  final bool back;

  @override
  Widget build(BuildContext context) {
    final canPop = back && Navigator.canPop(context);
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: context.isDark ? SystemUiOverlayStyle.light : SystemUiOverlayStyle.dark,
      child: Scaffold(
        body: SafeArea(
          bottom: false,
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 720),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Padding(
                    padding: const EdgeInsets.fromLTRB(8, 8, 8, 0),
                    child: Plate(
                      padding: header != null
                          ? const EdgeInsets.fromLTRB(16, 14, 16, 16)
                          : EdgeInsets.fromLTRB(canPop ? 8 : 20, 8, 8, 8),
                      child:
                          header ??
                          ConstrainedBox(
                            constraints: const BoxConstraints(minHeight: 48),
                            child: Row(
                              children: [
                                if (canPop) const AppBackButton(),
                                Expanded(
                                  child: Semantics(
                                    header: true,
                                    child: Text(
                                      title ?? '',
                                      style: context.sign(20, color: context.colors.onPlate),
                                    ),
                                  ),
                                ),
                                ...actions,
                              ],
                            ),
                          ),
                    ),
                  ),
                  OfflineBar(staleSince: staleSince),
                  Expanded(child: body),
                  if (footer != null)
                    SafeArea(
                      top: false,
                      minimum: const EdgeInsets.only(bottom: 12),
                      child: Padding(
                        padding: const EdgeInsets.fromLTRB(Shape.page, 10, Shape.page, 0),
                        child: footer,
                      ),
                    ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Un titre de section, dans la page.
class SectionTitle extends StatelessWidget {
  const SectionTitle(this.text, {super.key, this.trailing, this.top = 26});
  final String text;
  final Widget? trailing;
  final double top;

  @override
  Widget build(BuildContext context) => Padding(
    padding: EdgeInsets.only(top: top, bottom: 10),
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.center,
      children: [
        Expanded(
          child: Semantics(header: true, child: Text(text, style: context.sign(18.5))),
        ),
        ?trailing,
      ],
    ),
  );
}

/// Une feuille qui monte du bas, avec sa poignée et son titre.
Future<T?> openSheet<T>(BuildContext context, {String? title, required WidgetBuilder builder}) =>
    showModalBottomSheet<T>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      constraints: const BoxConstraints(maxWidth: 640),
      builder: (context) => Padding(
        padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
        child: SafeArea(
          top: false,
          minimum: const EdgeInsets.only(bottom: 16),
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(20, 12, 20, 0),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Center(
                  child: Container(
                    width: 44,
                    height: 4,
                    decoration: BoxDecoration(
                      color: context.scheme.outlineVariant,
                      borderRadius: BorderRadius.circular(9),
                    ),
                  ),
                ),
                const SizedBox(height: 16),
                if (title != null) ...[
                  Semantics(header: true, child: Text(title, style: context.sign(21))),
                  const SizedBox(height: 14),
                ],
                builder(context),
              ],
            ),
          ),
        ),
      ),
    );
