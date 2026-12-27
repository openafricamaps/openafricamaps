<?php

declare(strict_types=1);

namespace Tests\Support;

use App\Fleet\Fix;
use Carbon\CarbonImmutable;
use OpenAfricaMaps\Laravel\Coordinate;

/** Un véhicule qui roule vers l'est ou l'ouest, à partir d'un point de Bamako. */
final class Drive
{
    public const LATITUDE = 12.65;

    /** Un degré de longitude à cette latitude. */
    public const DEGREE = 108_490;

    /** @var list<Fix> */
    public array $fixes = [];

    public float $x = 0;

    public function __construct(public CarbonImmutable $at) {}

    public function roll(int $seconds, int $kmh, int $every = 15): self
    {
        for ($passed = 0; $passed < $seconds; $passed += $every) {
            $this->at = $this->at->addSeconds($every);
            $this->x += $kmh / 3.6 * $every;
            $this->fixes[] = new Fix($this->at, self::point($this->x), abs($kmh), $kmh < 0 ? 270 : 90, true, 8);
        }

        return $this;
    }

    /** Immobile, avec le tremblement d'un vrai GPS. */
    public function rest(int $seconds, int $noise = 20, int $every = 30): self
    {
        for ($passed = 0, $n = 0; $passed < $seconds; $passed += $every, $n++) {
            $this->at = $this->at->addSeconds($every);
            $this->fixes[] = new Fix($this->at, self::point($this->x + $noise * [0, 1, -1, 0.5][$n % 4]), $n % 4, null, false, 20);
        }

        return $this;
    }

    public function silence(int $seconds): self
    {
        $this->at = $this->at->addSeconds($seconds);

        return $this;
    }

    public static function point(float $meters): Coordinate
    {
        return new Coordinate(self::LATITUDE, -8.0 + $meters / self::DEGREE);
    }

    /** @return list<array<string, mixed>> Tel qu'un boîtier l'envoie. */
    public function rows(): array
    {
        return array_map(static fn (Fix $fix): array => [
            'recorded_at' => $fix->at->toIso8601ZuluString(),
            'latitude' => $fix->point->latitude,
            'longitude' => $fix->point->longitude,
            'speed' => $fix->speed,
            'heading' => $fix->heading,
            'ignition' => $fix->ignition,
            'accuracy' => $fix->accuracy,
        ], $this->fixes);
    }
}
