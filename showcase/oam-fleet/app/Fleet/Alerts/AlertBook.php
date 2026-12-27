<?php

declare(strict_types=1);

namespace App\Fleet\Alerts;

use App\Enums\AlertType;
use App\Models\Alert;
use App\Models\Casts\Point;
use App\Models\Vehicle;
use App\Models\Zone;
use Carbon\CarbonImmutable;
use OpenAfricaMaps\Laravel\Coordinate;

final class AlertBook
{
    /**
     * Écrit une alerte, une seule fois par évènement.
     *
     * @param  string  $event  Ce qui rend l'évènement unique.
     * @param  array<string, mixed>  $details
     * @return Alert|null Rien si l'évènement est déjà connu.
     */
    public function raise(
        Vehicle $vehicle,
        AlertType $type,
        string $title,
        CarbonImmutable $at,
        string $event,
        ?Coordinate $point = null,
        ?Zone $zone = null,
        array $details = [],
    ): ?Alert {
        $alert = new Alert([
            'organization_id' => $vehicle->organization_id,
            'vehicle_id' => $vehicle->id,
            'zone_id' => $zone?->id,
            'type' => $type,
            'title' => $title,
            'details' => $details ?: null,
            'location' => $point,
            'fingerprint' => "{$type->value}:{$vehicle->id}:{$event}",
            'occurred_at' => $at,
            'created_at' => CarbonImmutable::now(),
        ]);
        $alert->id = $alert->newUniqueId();
        $written = Alert::query()->insertOrIgnore([
            ...$alert->getAttributes(),
            'location' => $point === null ? null : Point::ewkt($point),
        ]);

        return $written === 0 ? null : $alert->setRelation('vehicle', $vehicle)->setRelation('zone', $zone);
    }
}
