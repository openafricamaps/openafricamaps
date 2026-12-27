<?php

declare(strict_types=1);

namespace App\Models\Casts;

use Illuminate\Contracts\Database\Eloquent\CastsAttributes;
use Illuminate\Database\Eloquent\Model;
use OpenAfricaMaps\Laravel\Coordinate;

/**
 * Un point PostGIS, lu et écrit comme une `Coordinate` du SDK : latitude
 * d'abord. PostgreSQL rend du EWKB en hexadécimal et accepte du EWKT.
 *
 * @implements CastsAttributes<Coordinate, Coordinate|array<array-key, float>>
 */
final class Point implements CastsAttributes
{
    public function get(Model $model, string $key, mixed $value, array $attributes): ?Coordinate
    {
        if ($value === null) {
            return null;
        }
        if (str_starts_with($value, 'SRID')) {
            sscanf($value, 'SRID=4326;POINT(%f %f)', $longitude, $latitude);

            return new Coordinate((float) $latitude, (float) $longitude);
        }
        // 1 octet d'ordre, 4 de type, 4 de SRID, puis deux nombres de 8 octets.
        ['x' => $longitude, 'y' => $latitude] = (array) unpack('ex/ey', (string) hex2bin(substr($value, 18)));

        return new Coordinate($latitude, $longitude);
    }

    public function set(Model $model, string $key, mixed $value, array $attributes): ?string
    {
        return $value === null ? null : self::ewkt(Coordinate::from($value));
    }

    public static function ewkt(Coordinate $point): string
    {
        return sprintf('SRID=4326;POINT(%.7F %.7F)', $point->longitude, $point->latitude);
    }
}
