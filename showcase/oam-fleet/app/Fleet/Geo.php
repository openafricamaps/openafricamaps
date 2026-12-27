<?php

declare(strict_types=1);

namespace App\Fleet;

use OpenAfricaMaps\Laravel\Coordinate;

final class Geo
{
    /** Distance à vol d'oiseau. */
    public static function meters(Coordinate $a, Coordinate $b): float
    {
        $latitude = deg2rad($b->latitude - $a->latitude);
        $longitude = deg2rad($b->longitude - $a->longitude);
        $h = sin($latitude / 2) ** 2
            + cos(deg2rad($a->latitude)) * cos(deg2rad($b->latitude)) * sin($longitude / 2) ** 2;

        return 12_742_017.6 * asin(min(1.0, sqrt($h)));
    }

    /** Direction de `$a` vers `$b`, en degrés depuis le nord. */
    public static function heading(Coordinate $a, Coordinate $b): int
    {
        $turn = deg2rad($b->longitude - $a->longitude);
        [$from, $to] = [deg2rad($a->latitude), deg2rad($b->latitude)];

        return (int) round(fmod(rad2deg(atan2(
            sin($turn) * cos($to),
            cos($from) * sin($to) - sin($from) * cos($to) * cos($turn),
        )) + 360, 360)) % 360;
    }
}
