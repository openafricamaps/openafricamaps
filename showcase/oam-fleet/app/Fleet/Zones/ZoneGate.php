<?php

declare(strict_types=1);

namespace App\Fleet\Zones;

/**
 * Dedans ou dehors, malgré le bruit du GPS.
 *
 * Autour du bord, une bande ne décide rien : le véhicule garde l'état d'avant.
 * Garé sur la limite, il ne fait donc pas une alerte à chaque position.
 */
final class ZoneGate
{
    public const NARROWEST = 15;

    public const WIDEST = 40;

    /**
     * @param  float  $edge  Mètres jusqu'au bord, négatifs à l'intérieur.
     * @param  bool|null  $before  Rien quand la zone ou le véhicule est nouveau.
     */
    public static function isInside(float $edge, ?bool $before, ?int $accuracy = null): bool
    {
        if ($before === null) {
            return $edge <= 0;
        }
        $band = max(self::NARROWEST, min(self::WIDEST, $accuracy ?? self::NARROWEST));

        return $before ? $edge <= $band : $edge < -$band;
    }
}
