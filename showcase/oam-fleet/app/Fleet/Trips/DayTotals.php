<?php

declare(strict_types=1);

namespace App\Fleet\Trips;

use App\Models\Trip;
use App\Support\Say;
use Carbon\CarbonImmutable;

/** La journée d'un véhicule en trois chiffres : ses trajets, sa conduite et sa distance. */
final class DayTotals
{
    /**
     * @param  list<string>|null  $vehicles  Tous si rien.
     * @return array<string, array{trips: int, seconds: int, meters: int}>
     */
    public static function of(CarbonImmutable $day, ?array $vehicles = null): array
    {
        $start = $day->setTimezone(Say::zone())->startOfDay();

        return Trip::query()->where('started_at', '>=', $start)->where('started_at', '<', $start->addDay())
            ->when($vehicles, fn ($query) => $query->whereIn('vehicle_id', $vehicles))->toBase()
            ->selectRaw('vehicle_id, count(*) as trips, coalesce(sum(moving_seconds), 0) as seconds, coalesce(sum(coalesce(matched_distance_m, raw_distance_m)), 0) as meters')
            ->groupBy('vehicle_id')->get()
            ->mapWithKeys(static fn (object $row): array => [$row->vehicle_id => [
                'trips' => (int) $row->trips,
                'seconds' => (int) $row->seconds,
                'meters' => (int) $row->meters,
            ]])->all();
    }
}
