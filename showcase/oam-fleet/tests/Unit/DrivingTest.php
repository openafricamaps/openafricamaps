<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Demo\Driving;
use App\Fleet\Geo;
use Carbon\CarbonImmutable;
use OpenAfricaMaps\Laravel\Coordinate;
use PHPUnit\Framework\TestCase;

/** Un véhicule simulé doit se conduire comme un vrai, sinon la démonstration ment. */
final class DrivingTest extends TestCase
{
    /** Deux kilomètres vers l'est, puis un angle droit, puis un kilomètre vers le nord. */
    private const LINE = [[-8.0, 12.6], [-7.9815, 12.6], [-7.9815, 12.609]];

    protected function setUp(): void
    {
        mt_srand(3);
    }

    /** @return list<array{speed: int, point: Coordinate}> Une mesure par seconde. */
    private function ride(float $cruise): array
    {
        $driving = new Driving(self::LINE, $cruise);
        $at = CarbonImmutable::parse('2026-01-05 08:00:00');
        $seen = [];
        while (! $driving->isOver() && count($seen) < 3600) {
            $driving->advance(1);
            $fix = $driving->fix($at = $at->addSecond());
            $seen[] = ['speed' => $fix->speed, 'point' => $fix->point];
        }

        return $seen;
    }

    public function test_il_arrive_au_bout_sans_depasser_sa_vitesse(): void
    {
        $ride = $this->ride(50);
        self::assertLessThan(3600, count($ride));
        self::assertLessThanOrEqual(50, max(array_column($ride, 'speed')));
        self::assertGreaterThan(48, max(array_column($ride, 'speed')));
        self::assertLessThan(40, Geo::meters($ride[count($ride) - 1]['point'], new Coordinate(12.609, -7.9815)));
    }

    public function test_il_freine_avant_un_angle_droit(): void
    {
        $corner = new Coordinate(12.6, -7.9815);
        $near = array_filter($this->ride(50), static fn (array $one): bool => Geo::meters($one['point'], $corner) < 8);
        self::assertNotEmpty($near);
        self::assertLessThan(25, min(array_column($near, 'speed')));
    }

    public function test_il_ne_saute_jamais(): void
    {
        $ride = $this->ride(50);
        for ($i = 1; $i < count($ride); $i++) {
            self::assertLessThanOrEqual(8, abs($ride[$i]['speed'] - $ride[$i - 1]['speed']));
        }
    }
}
