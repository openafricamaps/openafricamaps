<?php

declare(strict_types=1);

namespace App\Fleet\Trips;

use App\Fleet\Fix;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use OpenAfricaMaps\Laravel\Coordinate;

/** Lit les positions gardées. L'appelant a déjà vérifié à qui est le véhicule. */
final class Track
{
    /** @return list<Fix> */
    public function between(string $vehicleId, CarbonImmutable $from, ?CarbonImmutable $to): array
    {
        return array_values(DB::table('positions')
            ->selectRaw('recorded_at, ST_Y(location) as latitude, ST_X(location) as longitude, speed_kmh, heading, ignition, accuracy_m')
            ->where('vehicle_id', $vehicleId)
            ->where('recorded_at', '>=', $from)
            ->when($to, fn ($query) => $query->where('recorded_at', '<=', $to))
            ->orderBy('recorded_at')
            ->get()
            ->map(static fn (object $row): Fix => new Fix(
                at: CarbonImmutable::parse($row->recorded_at)->utc(),
                point: new Coordinate((float) $row->latitude, (float) $row->longitude),
                speed: (int) $row->speed_kmh,
                heading: $row->heading,
                ignition: $row->ignition,
                accuracy: $row->accuracy_m,
            ))
            ->all());
    }
}
