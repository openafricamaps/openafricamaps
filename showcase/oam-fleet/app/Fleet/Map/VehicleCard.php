<?php

declare(strict_types=1);

namespace App\Fleet\Map;

use App\Models\Vehicle;

/** Ce que la carte et la liste savent d'un véhicule. La même forme à l'ouverture et en direct. */
final class VehicleCard
{
    /** @return array<string, mixed> */
    public static function of(Vehicle $vehicle): array
    {
        $state = $vehicle->state;

        return [
            'id' => $vehicle->id,
            'name' => $vehicle->name,
            'plate' => $vehicle->plate,
            'kind' => $vehicle->kind->value,
            'demo' => $vehicle->is_demo,
            'driver' => $vehicle->assignment?->driver?->name,
            'at' => $state === null ? null : [$state->location->longitude, $state->location->latitude],
            'speed' => $state?->speed_kmh,
            'heading' => $state?->heading,
            'motion' => $state?->motion->value,
            'since' => $state?->motion_since->getTimestampMs(),
            'seen' => $state?->recorded_at->getTimestampMs(),
            'place' => $state?->place,
        ];
    }
}
