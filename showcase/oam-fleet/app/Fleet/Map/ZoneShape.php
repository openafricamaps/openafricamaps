<?php

declare(strict_types=1);

namespace App\Fleet\Map;

use App\Models\Zone;

/** Les zones en GeoJSON, pour la carte. */
final class ZoneShape
{
    /** Les couleurs proposées, lisibles sur la carte claire et sombre. */
    public const COLORS = [
        'petrol' => ['#0f7f93', 'Pétrole'],
        'ochre' => ['#b9770e', 'Ocre'],
        'brick' => ['#c2452d', 'Brique'],
        'leaf' => ['#2f8f4e', 'Feuille'],
        'indigo' => ['#5660c4', 'Indigo'],
        'slate' => ['#667a83', 'Ardoise'],
    ];

    /** @return list<array<string, mixed>> */
    public static function all(): array
    {
        return Zone::query()->selectRaw('zones.*, ST_AsGeoJSON(area, 6) as rings')->orderBy('name')->get()
            ->map(self::of(...))->all();
    }

    /** @return array<string, mixed> */
    public static function of(Zone $zone): array
    {
        return [
            'id' => $zone->id,
            'name' => $zone->name,
            'shape' => $zone->shape,
            'tint' => self::COLORS[$zone->color][0] ?? self::COLORS['petrol'][0],
            'center' => $zone->center?->toArray(),
            'radius' => $zone->radius_m,
            'rings' => json_decode((string) $zone->getAttribute('rings'), true, flags: JSON_THROW_ON_ERROR),
        ];
    }
}
