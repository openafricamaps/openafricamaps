<?php

declare(strict_types=1);

namespace App\Fleet;

use App\Models\Vehicle;

/** Les chiffres d'un véhicule sur une période. */
final readonly class VehicleTotals
{
    public function __construct(
        public Vehicle $vehicle,
        public int $meters,
        public int $trips,
        public int $moving,
        public int $paused,
        public int $fastest,
        public int $days,
        public int $speeding,
    ) {}
}
