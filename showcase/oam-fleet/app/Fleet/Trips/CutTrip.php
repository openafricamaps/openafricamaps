<?php

declare(strict_types=1);

namespace App\Fleet\Trips;

use App\Fleet\Fix;

/** Un trajet trouvé dans une suite de positions. */
final readonly class CutTrip
{
    /** @param  non-empty-list<Fix>  $fixes */
    public function __construct(
        public array $fixes,
        public int $meters,
        public int $movingSeconds,
        public int $pausedSeconds,
        public int $maxSpeed,
        public bool $isOpen,
    ) {}

    public function start(): Fix
    {
        return $this->fixes[0];
    }

    public function end(): Fix
    {
        return $this->fixes[array_key_last($this->fixes)];
    }
}
