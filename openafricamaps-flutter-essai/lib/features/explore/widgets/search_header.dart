import 'package:flutter/material.dart';
import 'package:get/get.dart';
import 'package:iconsax_plus/iconsax_plus.dart';
import 'package:openafricamaps_mobile/features/explore/controllers/explore_controller.dart';
import 'package:openafricamaps_mobile/features/explore/widgets/choice_pill.dart';
import 'package:openafricamaps_mobile/utils/constants/text_strings.dart';
import 'package:openafricamaps_mobile/utils/theme/design_tokens.dart';
import 'package:pointer_interceptor/pointer_interceptor.dart';

/// Champ de recherche, puis les catégories en une ligne qui défile.
class SearchHeader extends GetView<ExploreController> {
  const SearchHeader({super.key});

  static const Map<String, IconData> _icons = {
    'pharmacie': IconsaxPlusLinear.health,
    'restaurant-alimentation': IconsaxPlusLinear.coffee,
    'banque-transfert': IconsaxPlusLinear.bank,
    'station-service': IconsaxPlusLinear.gas_station,
    'sante-clinique': IconsaxPlusLinear.hospital,
    'marche-commerce': IconsaxPlusLinear.shop,
    'hotel-hebergement': IconsaxPlusLinear.building_3,
    'education-ecole': IconsaxPlusLinear.teacher,
  };

  @override
  Widget build(BuildContext context) => PointerInterceptor(
    child: Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        TextField(
          controller: controller.search,
          onChanged: controller.onQuery,
          onSubmitted: (_) => controller.query.value.length < 2 ? null : controller.runSearch(),
          onTapOutside: (_) => FocusManager.instance.primaryFocus?.unfocus(),
          textInputAction: TextInputAction.search,
          keyboardAppearance: Theme.of(context).brightness,
          decoration: InputDecoration(
            hintText: AppTexts.searchHint,
            prefixIcon: const Icon(IconsaxPlusLinear.search_normal_1),
            suffixIcon: Obx(
              () => controller.query.isEmpty
                  ? const SizedBox.shrink()
                  : IconButton(
                      tooltip: AppTexts.clearSearch,
                      icon: const Icon(IconsaxPlusLinear.close_circle),
                      onPressed: controller.close,
                    ),
            ),
          ),
        ),
        SizedBox(height: context.gap(8)),
        SizedBox(
          height: MediaQuery.textScalerOf(context).scale(20) + 28,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            itemCount: AppTexts.categories.length,
            separatorBuilder: (_, _) => SizedBox(width: context.gap(8)),
            itemBuilder: (_, i) {
              final MapEntry(key: slug, value: name) = AppTexts.categories.entries.elementAt(i);
              return Obx(
                () => ChoicePill(
                  icon: _icons[slug]!,
                  label: name,
                  selected: controller.category.value == slug,
                  onTap: () => controller.pickCategory(slug),
                ),
              );
            },
          ),
        ),
      ],
    ),
  );
}
