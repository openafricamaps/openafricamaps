<?php

declare(strict_types=1);

namespace App\Fleet\Trips;

use App\Models\Trip;
use App\Support\Say;
use Carbon\CarbonImmutable;

/** La journée d'un véhicule en morceaux de bande : début et largeur, en pourcentage de vingt-quatre heures. */
final class DayBand
{
    /**
     * @param  list<string>|null  $vehicles  Tous si rien.
     * @return array<string, list<array{0: float, 1: float, 2: bool}>>
     */
    public static function of(CarbonImmutable $day, ?array $vehicles = null): array
    {
        $start = $day->setTimezone(Say::zone())->startOfDay();
        $end = $start->addDay();
        $bands = [];
        $trips = Trip::query()->select(['vehicle_id', 'started_at', 'ended_at', 'is_open'])
            ->where('started_at', '<', $end)->where('ended_at', '>', $start)
            ->when($vehicles, fn ($query) => $query->whereIn('vehicle_id', $vehicles))
            ->orderBy('started_at')->get();
        foreach ($trips as $trip) {
            $from = max(0, $trip->started_at->getTimestamp() - $start->getTimestamp());
            $to = min(86_400, $trip->ended_at->getTimestamp() - $start->getTimestamp());
            $bands[$trip->vehicle_id][] = [round($from / 864, 2), round(($to - $from) / 864, 2), $trip->is_open];
        }

        return $bands;
    }

    /** Où en est la journée, en pourcentage. */
    public static function now(): float
    {
        $now = Say::now();

        return round(($now->getTimestamp() - $now->startOfDay()->getTimestamp()) / 864, 2);
    }
}
