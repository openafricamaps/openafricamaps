<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Enums\AlertType;
use App\Enums\Motion;
use App\Events\AlertRaised;
use App\Fleet\Alerts\AlertBook;
use App\Models\VehicleState;
use App\Tenancy\Tenancy;
use Illuminate\Console\Command;

/** Un véhicule garé peut se taire. Un véhicule qui roulait et se tait, non. */
final class CheckSilence extends Command
{
    protected $signature = 'fleet:check-silence';

    protected $description = 'Signale les véhicules en marche dont le boîtier ne répond plus';

    public function handle(Tenancy $tenancy, AlertBook $alerts): int
    {
        $tenancy->everywhere(function () use ($alerts): void {
            VehicleState::query()->with('vehicle.organization')
                ->join('organizations', 'organizations.id', '=', 'vehicle_states.organization_id')
                ->select('vehicle_states.*')
                ->whereNull('silent_since')
                ->where('motion', '!=', Motion::Stopped)
                ->whereRaw("received_at < now() - organizations.silence_minutes * interval '1 minute'")
                ->whereHas('vehicle', fn ($query) => $query->whereNull('archived_at'))
                ->get()->each(function (VehicleState $state) use ($alerts): void {
                    $alert = $alerts->raise(
                        $state->vehicle, AlertType::Silence, 'Plus de position alors qu’il roulait', $state->recorded_at,
                        (string) $state->recorded_at->getTimestamp(), $state->location,
                    );
                    $state->fill(['silent_since' => $state->recorded_at])->save();
                    if ($alert !== null) {
                        rescue(fn () => AlertRaised::dispatch($alert));
                    }
                });
        });

        return self::SUCCESS;
    }
}
