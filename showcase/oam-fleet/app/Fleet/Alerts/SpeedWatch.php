<?php

declare(strict_types=1);

namespace App\Fleet\Alerts;

/**
 * Un excès de vitesse, une alerte. Il commence après deux positions de suite
 * au-dessus de la limite, plus une marge, et finit quand le véhicule repasse
 * sous la limite.
 */
final class SpeedWatch
{
    public const MARGIN = 5;

    public const POINTS = 2;

    public function __construct(public int $fastPoints, public bool $speeding) {}

    /** Vrai quand cette position ouvre un nouvel excès. */
    public function see(int $speed, int $limit): bool
    {
        if ($this->speeding) {
            if ($speed <= $limit) {
                $this->speeding = false;
                $this->fastPoints = 0;
            }

            return false;
        }
        $this->fastPoints = $speed > $limit + self::MARGIN ? $this->fastPoints + 1 : 0;

        return $this->speeding = $this->fastPoints >= self::POINTS;
    }
}
