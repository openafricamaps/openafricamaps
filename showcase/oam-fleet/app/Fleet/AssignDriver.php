<?php

declare(strict_types=1);

namespace App\Fleet;

use App\Models\Assignment;
use App\Models\Driver;
use App\Models\Vehicle;
use App\Support\Journal;
use Illuminate\Support\Facades\DB;

/** Un chauffeur au volant d'un véhicule. L'ancienne affectation est fermée, pas effacée : l'historique garde qui conduisait. */
final class AssignDriver
{
    public function __invoke(Vehicle $vehicle, ?Driver $driver): void
    {
        DB::transaction(function () use ($vehicle, $driver): void {
            $now = now();
            $current = Assignment::query()->whereNull('ended_at')
                ->where(fn ($query) => $query->where('vehicle_id', $vehicle->id)->orWhere('driver_id', $driver?->id))
                ->lockForUpdate()->get();
            if ($driver !== null && $current->contains(fn (Assignment $one): bool => $one->vehicle_id === $vehicle->id && $one->driver_id === $driver->id)) {
                return;
            }
            Assignment::query()->whereKey($current->modelKeys())->update(['ended_at' => $now]);
            if ($driver !== null) {
                Assignment::query()->create(['vehicle_id' => $vehicle->id, 'driver_id' => $driver->id, 'started_at' => $now]);
            }
        });
        Journal::write('driver.assigned', $vehicle->name, ['chauffeur' => $driver->name ?? 'personne']);
    }
}
