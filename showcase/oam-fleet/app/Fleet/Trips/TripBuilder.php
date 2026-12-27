<?php

declare(strict_types=1);

namespace App\Fleet\Trips;

use App\Models\Assignment;
use App\Models\Trip;
use App\Models\Vehicle;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/** Tient les trajets d'un véhicule à jour, à partir de ses positions. */
final readonly class TripBuilder
{
    public function __construct(private TripCutter $cutter, private Track $track) {}

    /**
     * Refait les trajets depuis `$from`. Des positions arrivées en retard
     * peuvent en créer un, en allonger un ou en réunir deux : on repart donc du
     * trajet d'avant, et le résultat ne dépend pas de l'ordre d'arrivée.
     *
     * @return list<Trip> Les trajets nouveaux ou changés.
     */
    public function rebuild(Vehicle $vehicle, CarbonImmutable $from): array
    {
        return DB::transaction(function () use ($vehicle, $from): array {
            $start = $vehicle->trips()->where('started_at', '<=', $from)->max('started_at');
            $start = $start === null ? $from->subHour() : CarbonImmutable::parse($start);

            /** @var array<int, Trip> $known */
            $known = $vehicle->trips()->where('started_at', '>=', $start)->get()
                ->keyBy(fn (Trip $trip): int => $trip->started_at->getTimestamp())->all();
            $changed = [];
            foreach ($this->cutter->cut($this->track->between($vehicle->id, $start, null)) as $cut) {
                $at = $cut->start()->at->getTimestamp();
                $trip = $known[$at] ?? new Trip(['organization_id' => $vehicle->organization_id, 'vehicle_id' => $vehicle->id]);
                unset($known[$at]);
                $this->write($trip, $cut);
                if ($trip->isDirty()) {
                    $trip->save();
                    $changed[] = $trip;
                }
            }
            Trip::query()->whereKey(array_map(static fn (Trip $trip): string => $trip->id, array_values($known)))->delete();

            return $changed;
        });
    }

    private function write(Trip $trip, CutTrip $cut): void
    {
        $end = $cut->end();
        if ($trip->exists && $trip->ended_at == $end->at && $trip->points_count === count($cut->fixes)) {
            $trip->is_open = $cut->isOpen;

            return;
        }
        $start = $cut->start();
        $trip->fill([
            'driver_id' => Assignment::query()
                ->where('vehicle_id', $trip->vehicle_id)
                ->where('started_at', '<=', $end->at)
                ->where(fn ($query) => $query->whereNull('ended_at')->orWhere('ended_at', '>', $start->at))
                ->latest('started_at')->value('driver_id'),
            'started_at' => $start->at,
            'ended_at' => $end->at,
            'is_open' => $cut->isOpen,
            'start_location' => $start->point,
            'end_location' => $end->point,
            'end_place' => null,
            'raw_distance_m' => $cut->meters,
            'matched_distance_m' => null,
            'matched_lines' => null,
            'matching' => 'pending',
            'moving_seconds' => $cut->movingSeconds,
            'paused_seconds' => $cut->pausedSeconds,
            'max_speed_kmh' => $cut->maxSpeed,
            'points_count' => count($cut->fixes),
        ]);
    }
}
