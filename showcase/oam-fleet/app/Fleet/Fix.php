<?php

declare(strict_types=1);

namespace App\Fleet;

use Carbon\CarbonImmutable;
use OpenAfricaMaps\Laravel\Coordinate;

/** Une position envoyée par un boîtier. */
final readonly class Fix
{
    public function __construct(
        public CarbonImmutable $at,
        public Coordinate $point,
        public int $speed = 0,
        public ?int $heading = null,
        public ?bool $ignition = null,
        public ?int $accuracy = null,
    ) {}

    public function metersTo(self $other): float
    {
        return Geo::meters($this->point, $other->point);
    }

    public function secondsTo(self $other): int
    {
        return $other->at->getTimestamp() - $this->at->getTimestamp();
    }
}
