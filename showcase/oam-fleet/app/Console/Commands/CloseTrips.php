<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Jobs\RebuildTrips;
use App\Models\Trip;
use App\Models\VehicleState;
use App\Tenancy\Tenancy;
use Illuminate\Console\Command;

/** Un moteur coupé fait souvent taire le boîtier : aucune position ne viendra dire que le trajet est fini. */
final class CloseTrips extends Command
{
    protected $signature = 'fleet:close-trips';

    protected $description = 'Ferme les trajets dont les positions ont cessé';

    public function handle(Tenancy $tenancy): int
    {
        $tenancy->everywhere(fn () => Trip::query()->where('is_open', true)->where('ended_at', '<', now()->subMinutes(16))
            ->get()->each(function (Trip $trip): void {
                VehicleState::query()->whereKey($trip->vehicle_id)->whereNull('trips_from')->update(['trips_from' => $trip->started_at]);
                RebuildTrips::dispatch($trip->organization_id, $trip->vehicle_id);
            }));

        return self::SUCCESS;
    }
}
