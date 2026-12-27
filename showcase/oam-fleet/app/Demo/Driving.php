<?php

declare(strict_types=1);

namespace App\Demo;

use App\Fleet\Fix;
use App\Fleet\Geo;
use Carbon\CarbonImmutable;
use OpenAfricaMaps\Laravel\Coordinate;

/**
 * Fait rouler un véhicule simulé le long d'une vraie route : il accélère,
 * freine aux virages, attend parfois à un carrefour, et son GPS tremble.
 */
final class Driving
{
    private const ACCELERATION = 1.1;

    private const BRAKING = 1.7;

    /** @var list<float> Mètres depuis le départ, à chaque sommet. */
    private array $along = [0.0];

    /** @var list<float> Vitesse permise à chaque sommet, en m/s. */
    private array $allowed = [];

    /** @var array<int, int> Secondes d'attente, par sommet. */
    private array $waits = [];

    private float $done = 0;

    private float $speed = 0;

    private int $corner = 1;

    private int $waiting = 0;

    /** @param  list<array{0: float, 1: float}>  $line  Longitude d'abord, comme GeoJSON. */
    public function __construct(private readonly array $line, private readonly float $cruiseKmh)
    {
        $last = count($line) - 1;
        for ($i = 1; $i <= $last; $i++) {
            $this->along[$i] = $this->along[$i - 1] + Geo::meters(self::point($line[$i - 1]), self::point($line[$i]));
        }
        for ($i = 0; $i <= $last; $i++) {
            $turn = $i === 0 || $i === $last ? 180 : $this->turnAt($i);
            $this->allowed[$i] = match (true) {
                $turn > 150 => 0.0,
                $turn > 55 => 4.0,
                $turn > 25 => min(8.0, $cruiseKmh / 3.6),
                default => $cruiseKmh / 3.6,
            };
            if ($i !== 0 && $i !== $last && $turn > 55 && mt_rand(1, 100) <= 22) {
                $this->waits[$i] = mt_rand(15, 70);
                $this->allowed[$i] = 0.0;
            }
        }
    }

    public function isOver(): bool
    {
        return $this->done >= end($this->along) - 1;
    }

    /** Avance d'une seconde à la fois. */
    public function advance(int $seconds): void
    {
        $end = end($this->along);
        while ($seconds-- > 0 && ! $this->isOver()) {
            if ($this->waiting > 0) {
                $this->waiting--;
                $this->speed = 0;

                continue;
            }
            $ahead = $this->along[$this->corner] - $this->done;
            // Assez vite pour ne jamais s'arrêter avant un virage, assez lentement pour y arriver.
            $target = max(1.5, min($this->allowed[$this->corner - 1] ?: $this->cruiseKmh / 3.6, $this->limitAhead()));
            $this->speed = $this->speed < $target
                ? min($target, $this->speed + self::ACCELERATION)
                : max($target, $this->speed - self::BRAKING);
            $this->done = min($end, $this->done + $this->speed);
            while ($this->corner < count($this->along) - 1 && $this->done >= $this->along[$this->corner]) {
                if (isset($this->waits[$this->corner])) {
                    $this->waiting = $this->waits[$this->corner];
                }
                $this->corner++;
            }
            if ($ahead <= 0 && $this->corner === count($this->along) - 1 && $this->done >= $end) {
                break;
            }
        }
    }

    public function fix(CarbonImmutable $at): Fix
    {
        $i = $this->corner;
        $wide = max(0.1, $this->along[$i] - $this->along[$i - 1]);
        $part = min(1, max(0, ($this->done - $this->along[$i - 1]) / $wide));
        [$x0, $y0] = $this->line[$i - 1];
        [$x1, $y1] = $this->line[$i];

        return new Fix(
            at: $at,
            point: self::shake(new Coordinate($y0 + ($y1 - $y0) * $part, $x0 + ($x1 - $x0) * $part), 4),
            speed: (int) round($this->speed * 3.6),
            heading: $this->speed > 1 ? Geo::heading(self::point($this->line[$i - 1]), self::point($this->line[$i])) : null,
            ignition: true,
            accuracy: mt_rand(4, 12),
        );
    }

    /** Le bruit d'un GPS, autour du vrai point. */
    public static function shake(Coordinate $point, float $meters): Coordinate
    {
        $far = $meters * sqrt(-2 * log(mt_rand(1, 10_000) / 10_001));
        $turn = mt_rand(0, 6283) / 1000;

        return new Coordinate(
            $point->latitude + $far * sin($turn) / 110_574,
            $point->longitude + $far * cos($turn) / (111_320 * cos(deg2rad($point->latitude))),
        );
    }

    /** La vitesse qui permet encore de freiner pour chaque virage qui vient. */
    private function limitAhead(): float
    {
        $limit = 99.0;
        for ($i = $this->corner; $i < count($this->along); $i++) {
            $far = $this->along[$i] - $this->done;
            if ($far > 400) {
                break;
            }
            $limit = min($limit, sqrt($this->allowed[$i] ** 2 + 2 * self::BRAKING * 0.6 * max(0, $far)));
        }

        return $limit;
    }

    private function turnAt(int $i): float
    {
        $before = Geo::heading(self::point($this->line[$i - 1]), self::point($this->line[$i]));
        $after = Geo::heading(self::point($this->line[$i]), self::point($this->line[$i + 1]));
        $turn = abs($after - $before);

        return $turn > 180 ? 360 - $turn : $turn;
    }

    /** @param  array{0: float, 1: float}  $pair */
    private static function point(array $pair): Coordinate
    {
        return new Coordinate($pair[1], $pair[0]);
    }
}
