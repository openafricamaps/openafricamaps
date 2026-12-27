<?php

declare(strict_types=1);

namespace App\Fleet\Trips;

use App\Fleet\Fix;
use Carbon\CarbonImmutable;

/**
 * Découpe une suite de positions en trajets.
 *
 * Un GPS immobile bouge quand même, de quelques dizaines de mètres : on ne se
 * fie donc ni à la vitesse seule, ni au moindre déplacement.
 *
 * - Un trajet commence quand le véhicule sort du rayon où il était posé.
 * - Il finit quand le véhicule reste dans un même rayon assez longtemps, ou
 *   quand les positions manquent trop longtemps.
 * - Un feu rouge ou un bouchon n'est qu'une pause dans le trajet.
 */
final readonly class TripCutter
{
    public function __construct(
        private int $restRadius = 60,
        private int $restSeconds = 300,
        private int $gapSeconds = 900,
        private int $minMeters = 200,
        private int $impossibleKmh = 200,
    ) {}

    /**
     * @param  list<Fix>  $fixes  Dans l'ordre du temps.
     * @return list<CutTrip>
     */
    public function cut(array $fixes, ?CarbonImmutable $now = null): array
    {
        $trips = [];
        $current = null;
        $rest = 0;
        $anchor = $last = null;

        foreach ($this->plausible($fixes) as $fix) {
            $lost = $last !== null && $last->secondsTo($fix) > $this->gapSeconds;

            if ($current !== null && $lost) {
                $trips[] = $this->measure($current, false);
                $current = null;
                $anchor = $last;
            }

            if ($current === null) {
                $anchor ??= $fix;
                $far = $anchor->metersTo($fix);
                if ($far > $this->restRadius && ($fix->speed >= 5 || $far > 2 * $this->restRadius)) {
                    // Il part du dernier point où il était encore posé. Après un silence, on ne sait pas quand il est parti.
                    $current = $lost || $last === null ? [$fix] : [$last, $fix];
                    $rest = count($current) - 1;
                }
                $last = $fix;

                continue;
            }

            $current[] = $fix;
            $last = $fix;
            if ($current[$rest]->metersTo($fix) > $this->restRadius) {
                $rest = count($current) - 1;
            } elseif ($current[$rest]->secondsTo($fix) >= $this->restSeconds) {
                $anchor = $current[$rest];
                $trips[] = $this->measure(array_slice($current, 0, $rest + 1), false);
                $current = null;
            }
        }

        if ($current !== null) {
            $silent = ($now ?? CarbonImmutable::now())->getTimestamp() - $last->at->getTimestamp();
            $trips[] = $this->measure($current, $silent <= $this->gapSeconds);
        }

        return array_values(array_filter($trips, fn (CutTrip $trip): bool => $trip->meters >= $this->minMeters));
    }

    /**
     * Sans les sauts qu'aucun véhicule ne peut faire.
     *
     * @param  list<Fix>  $fixes
     * @return list<Fix>
     */
    private function plausible(array $fixes): array
    {
        $kept = [];
        $refused = 0;
        foreach ($fixes as $fix) {
            $before = $kept === [] ? null : $kept[array_key_last($kept)];
            if ($before !== null) {
                $seconds = max(1, $before->secondsTo($fix));
                $jumps = $before->metersTo($fix) / $seconds * 3.6 > $this->impossibleKmh;
                // Trois refus de suite : c'est le point d'avant qui était faux.
                if ($jumps && $refused < 3) {
                    $refused++;

                    continue;
                }
            }
            $refused = 0;
            $kept[] = $fix;
        }

        return $kept;
    }

    /** @param  non-empty-list<Fix>  $fixes */
    private function measure(array $fixes, bool $isOpen): CutTrip
    {
        $meters = 0.0;
        $moving = 0;
        $mark = $fixes[0];
        foreach ($fixes as $index => $fix) {
            if ($index === 0) {
                continue;
            }
            // Sous dix mètres, c'est le bruit du GPS : on attend d'être plus loin.
            $step = $mark->metersTo($fix);
            if ($step >= 10) {
                $meters += $step;
                $mark = $fix;
            }
            if ($fix->speed >= 5 || $step >= 25) {
                $moving += $fixes[$index - 1]->secondsTo($fix);
            }
        }
        $total = $fixes[0]->secondsTo($fixes[array_key_last($fixes)]);

        return new CutTrip(
            fixes: $fixes,
            meters: (int) round($meters),
            movingSeconds: $moving,
            pausedSeconds: max(0, $total - $moving),
            maxSpeed: max(array_map(static fn (Fix $fix): int => $fix->speed, $fixes)),
            isOpen: $isOpen,
        );
    }
}
