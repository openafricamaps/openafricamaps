import 'package:flutter/material.dart';
import 'package:get/get.dart';
import 'package:iconsax_plus/iconsax_plus.dart';
import 'package:openafricamaps/openafricamaps.dart';
import 'package:openafricamaps_mobile/common/widgets/adaptive_platform.dart';
import 'package:openafricamaps_mobile/common/widgets/responsive.dart';
import 'package:openafricamaps_mobile/data/repositories/maps_repository.dart';
import 'package:openafricamaps_mobile/data/services/offline_service.dart';
import 'package:openafricamaps_mobile/utils/constants/text_strings.dart';
import 'package:openafricamaps_mobile/utils/popups/loaders.dart';
import 'package:openafricamaps_mobile/utils/theme/design_tokens.dart';

/// Télécharger une zone, la supprimer, et choisir de l'utiliser à la place du service.
class OfflineScreen extends StatefulWidget {
  const OfflineScreen({super.key});

  @override
  State<OfflineScreen> createState() => _OfflineScreenState();
}

class _OfflineScreenState extends State<OfflineScreen> {
  final OfflineService _offline = Get.find();
  List<OfflinePack> _available = const [];
  String? _message;
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    String? message;
    try {
      _available = await _offline.available();
      if (_available.isEmpty) message = AppTexts.offlineNone;
    } on Exception catch (error) {
      message = MapsRepository.explain(error);
    }
    if (!mounted) return;
    setState(() {
      _loading = false;
      _message = message;
    });
  }

  Future<void> _run(Future<void> Function() action) async {
    try {
      await action();
    } on Exception catch (error) {
      AppLoaders.warningSnackBar(title: MapsRepository.explain(error));
    }
  }

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    return Scaffold(
      appBar: AppBar(leading: const AppBackButton(), title: const Text(AppTexts.offlineTitle)),
      body: ContentColumn(
        child: Obx(() {
          final installed = {for (final pack in _offline.installed) pack.id: pack};
          final packs = {...installed, for (final pack in _available) pack.id: pack}.values;
          return ListView(
            padding: EdgeInsets.symmetric(vertical: context.gap(8)),
            children: [
              Padding(
                padding: EdgeInsets.symmetric(horizontal: context.gap(16), vertical: context.gap(8)),
                child: Text(
                  AppTexts.offlineHelp,
                  style: text.bodyMedium?.copyWith(color: context.scheme.onSurfaceVariant),
                ),
              ),
              if (installed.isNotEmpty)
                SwitchListTile.adaptive(
                  title: const Text(AppTexts.offlineUse),
                  value: _offline.active.value,
                  onChanged: _offline.setActive,
                ),
              for (final pack in packs)
                _PackTile(
                  pack: pack,
                  local: installed[pack.id],
                  progress: _offline.downloading.value == pack.id ? _offline.progress.value : null,
                  onDownload: _offline.downloading.value == null ? () => _run(() => _offline.download(pack)) : null,
                  onDelete: () => _run(() => _offline.delete(pack)),
                ),
              if (_loading)
                Padding(
                  padding: EdgeInsets.all(context.gap(24)),
                  child: const Center(child: CircularProgressIndicator.adaptive()),
                )
              else if (_message case final message?)
                ListTile(
                  title: Text(message),
                  trailing: TextButton(onPressed: _load, child: const Text(AppTexts.retry)),
                ),
            ],
          );
        }),
      ),
    );
  }
}

class _PackTile extends StatelessWidget {
  const _PackTile({
    required this.pack,
    required this.local,
    required this.progress,
    required this.onDownload,
    required this.onDelete,
  });

  final OfflinePack pack;

  /// La version sur l'appareil, s'il y en a une.
  final OfflinePack? local;
  final double? progress;
  final VoidCallback? onDownload;
  final VoidCallback onDelete;

  @override
  Widget build(BuildContext context) {
    final megabytes = (pack.sizeBytes + (pack.searchSizeBytes ?? 0)) / 1000000;
    final size = '${megabytes.toStringAsFixed(1).replaceAll('.', ',')} Mo';
    final outdated = local != null && pack.createdAt.isAfter(local!.createdAt);
    return ListTile(
      leading: const Icon(IconsaxPlusLinear.map_1),
      title: Text(pack.name),
      subtitle: progress == null
          ? Text(local == null ? size : '$size · ${outdated ? AppTexts.offlineOutdated : AppTexts.offlineReady}')
          : Padding(
              padding: EdgeInsets.only(top: context.gap(8)),
              child: LinearProgressIndicator(value: progress),
            ),
      trailing: progress != null
          ? null
          : local == null || outdated
          ? IconButton(
              tooltip: AppTexts.offlineDownload,
              onPressed: onDownload,
              icon: const Icon(IconsaxPlusLinear.document_download),
            )
          : IconButton(
              tooltip: AppTexts.offlineDelete,
              onPressed: onDelete,
              icon: const Icon(IconsaxPlusLinear.trash),
            ),
    );
  }
}
