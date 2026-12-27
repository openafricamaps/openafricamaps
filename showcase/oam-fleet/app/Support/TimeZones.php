<?php

declare(strict_types=1);

namespace App\Support;

/** Les fuseaux proposés : ceux d'Afrique, avec leur décalage. */
final class TimeZones
{
    /** @return array<string, string> */
    public static function all(): array
    {
        $zones = [];
        foreach (timezone_identifiers_list(\DateTimeZone::AFRICA) as $zone) {
            $zones[$zone] = str_replace('_', ' ', substr($zone, 7)).' (UTC'.now($zone)->format('P').')';
        }
        asort($zones);

        return $zones;
    }
}
