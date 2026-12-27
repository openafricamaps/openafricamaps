<?php

declare(strict_types=1);

namespace App\Jobs;

use App\Events\VehicleMoved;
use App\Fleet\Map\Atlas;
use App\Models\Vehicle;
use App\Models\VehicleState;
use App\Tenancy\Tenancy;
use Illuminate\Contracts\Queue\ShouldBeUnique;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

/** Met des mots sur la position d'un véhicule. Une demande à la fois par véhicule. */
final class LocateVehicle implements ShouldBeUnique, ShouldQueue
{
    use Queueable;

    public int $tries = 1;

    public int $uniqueFor = 60;

    public function __construct(private readonly string $organizationId, private readonly string $vehicleId) {}

    public function uniqueId(): string
    {
        return $this->vehicleId;
    }

    public function handle(Tenancy $tenancy, Atlas $atlas): void
    {
        $tenancy->as($this->organizationId, function () use ($atlas): void {
            $vehicle = Vehicle::query()->with('state')->find($this->vehicleId);
            if ($vehicle?->state === null) {
                return;
            }
            $point = $vehicle->state->location;
            $place = $atlas->describe($point);
            if ($place === null) {
                return;
            }
            // Seulement ces deux colonnes : le véhicule a pu bouger pendant la demande.
            $vehicle->state->fill(['place' => $place, 'place_location' => $point])->save();
            $vehicle->setRelation('state', VehicleState::query()->find($vehicle->id));
            rescue(fn () => VehicleMoved::dispatch($vehicle));
        });
    }
}
