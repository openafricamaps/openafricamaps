<?php

declare(strict_types=1);

namespace App\Demo;

use App\Fleet\Fix;
use Carbon\CarbonImmutable;
use OpenAfricaMaps\Laravel\Coordinate;

/** Les positions d'une journée de travail : le dépôt, quelques visites, le retour. */
final readonly class Day
{
    public function __construct(private Roads $roads) {}

    /**
     * @param  list<string>  $stops
     * @param  int  $cruise  La vitesse visée sur une route libre.
     * @return list<Fix>
     */
    public function fixes(CarbonImmutable $morning, array $stops, int $cruise, CarbonImmutable $until, int $every = 20): array
    {
        $fixes = [];
        $at = $morning;
        $here = Places::DEPOT;
        foreach ([...$stops, Places::DEPOT] as $next) {
            if ($next === $here) {
                continue;
            }
            // Une ville par la route : on roule plus vite entre deux villes que dans Bamako.
            $far = in_array('koulikoro', [$here, $next], true);
            $driving = new Driving($this->roads->between($here, $next), $far ? $cruise + 34 : $cruise);
            while (! $driving->isOver() && $at < $until) {
                $driving->advance($every);
                $at = $at->addSeconds($every);
                $fixes[] = $driving->fix($at);
            }
            $here = $next;
            $at = $this->rest($fixes, $at, $here, $next === Places::DEPOT ? 40 : mt_rand(9, 55), $until);
            if ($at >= $until) {
                break;
            }
        }

        return $fixes;
    }

    /**
     * Moteur coupé, un boîtier parle peu.
     *
     * @param  list<Fix>  $fixes
     */
    private function rest(array &$fixes, CarbonImmutable $at, string $place, int $minutes, CarbonImmutable $until): CarbonImmutable
    {
        [$latitude, $longitude] = Places::ALL[$place];
        // Là où il s'est arrêté, pas au milieu du lieu.
        $point = $fixes === [] ? new Coordinate($latitude, $longitude) : $fixes[count($fixes) - 1]->point;
        for ($passed = 0; $passed < $minutes * 60 && $at < $until; $passed += 120) {
            $at = $at->addSeconds(120);
            $fixes[] = new Fix($at, Driving::shake($point, 6), 0, null, false, mt_rand(5, 18));
        }

        return $at;
    }
}
