<?php

declare(strict_types=1);

namespace App\Fleet\Trips;

use App\Fleet\Fix;
use App\Models\Trip;
use OpenAfricaMaps\Laravel\Exceptions\OamException;
use OpenAfricaMaps\Laravel\OamClient;

/**
 * Pose un trajet sur les routes, avec `mapMatching`.
 *
 * Le service prend cent points à la fois et écarte sans le dire ceux dont
 * l'heure, à la seconde, n'avance pas. On lui envoie donc des heures qui
 * avancent, et on ne garde sa distance que si elle ressemble à la nôtre.
 */
final readonly class RoadMatcher
{
    private const PER_CALL = 100;

    private const MOST_CALLS = 8;

    public function __construct(private OamClient $oam, private Track $track) {}

    public function match(Trip $trip): void
    {
        $fixes = $this->thin($this->track->between($trip->vehicle_id, $trip->started_at, $trip->ended_at));
        $lines = [];
        $meters = 0;
        try {
            for ($offset = 0; $offset < count($fixes) - 1; $offset += self::PER_CALL - 1) {
                $match = $this->oam->mapMatching(array_map(static fn (Fix $fix): array => [
                    'location' => $fix->point,
                    'timestamp' => $fix->at,
                    'accuracyMeters' => max(5, $fix->accuracy ?? 15),
                ], array_slice($fixes, $offset, self::PER_CALL)), $trip->vehicle->kind->transportMode())->data;
                $meters += $match->distanceMeters;
                foreach ($match->segments as $segment) {
                    $lines[] = $segment->geometry['coordinates'];
                }
            }
        } catch (OamException) {
            $trip->update(['matching' => 'failed']);

            return;
        }
        $ratio = $meters / max(1, $trip->raw_distance_m);
        $trip->update($lines !== [] && $ratio > 0.75 && $ratio < 1.35
            ? ['matching' => 'done', 'matched_distance_m' => (int) round($meters), 'matched_lines' => $lines]
            : ['matching' => 'rejected']);
    }

    /**
     * Un point tous les vingt mètres suffit, et huit appels au plus.
     *
     * @param  list<Fix>  $fixes
     * @return list<Fix>
     */
    private function thin(array $fixes): array
    {
        $kept = [];
        foreach ($fixes as $index => $fix) {
            $before = $kept === [] ? null : $kept[count($kept) - 1];
            if ($before === null || ($before->secondsTo($fix) > 0 && ($before->metersTo($fix) >= 20 || $index === count($fixes) - 1))) {
                $kept[] = $fix;
            }
        }
        $most = self::MOST_CALLS * (self::PER_CALL - 1);
        if (count($kept) <= $most) {
            return $kept;
        }
        $step = count($kept) / $most;

        return array_map(static fn (int $n): Fix => $kept[(int) min(count($kept) - 1, round($n * $step))], range(0, $most));
    }
}
