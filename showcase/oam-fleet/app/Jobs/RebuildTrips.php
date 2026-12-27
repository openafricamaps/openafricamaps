<?php

declare(strict_types=1);

namespace App\Jobs;

use App\Fleet\Trips\TripBuilder;
use App\Models\Vehicle;
use App\Models\VehicleState;
use App\Tenancy\Tenancy;
use Illuminate\Contracts\Queue\ShouldBeUniqueUntilProcessing;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\DB;

/** Refait les trajets d'un véhicule depuis la première position nouvelle. Une seule en attente par véhicule. */
final class RebuildTrips implements ShouldBeUniqueUntilProcessing, ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    public int $uniqueFor = 300;

    public function __construct(
        private readonly string $organizationId,
        private readonly string $vehicleId,
    ) {}

    public function uniqueId(): string
    {
        return $this->vehicleId;
    }

    public function handle(Tenancy $tenancy, TripBuilder $builder): void
    {
        $tenancy->as($this->organizationId, function () use ($builder): void {
            $changed = DB::transaction(function () use ($builder): array {
                // Le verrou fait attendre un autre passage sur le même véhicule, et la date n'est rendue qu'après.
                $state = VehicleState::query()->lockForUpdate()->find($this->vehicleId);
                if ($state?->trips_from === null) {
                    return [];
                }
                $from = $state->trips_from;
                VehicleState::query()->whereKey($this->vehicleId)->update(['trips_from' => null]);

                return $builder->rebuild(Vehicle::query()->findOrFail($this->vehicleId), $from);
            });
            foreach ($changed as $trip) {
                if (! $trip->is_open) {
                    FinishTrip::dispatch($this->organizationId, $trip->id);
                }
            }
        });
    }
}
