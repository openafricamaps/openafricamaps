<?php

declare(strict_types=1);

namespace App\Demo;

use OpenAfricaMaps\Laravel\OamClient;
use RuntimeException;

/** Les trajets de la démonstration, enregistrés une fois depuis `directions` : le remplissage marche sans réseau. */
final class Roads
{
    private const FILE = 'seeders/data/roads.json';

    /** @var array<string, list<array{0: float, 1: float}>> */
    private array $lines;

    public function __construct()
    {
        $this->lines = json_decode((string) file_get_contents(database_path(self::FILE)), true, flags: JSON_THROW_ON_ERROR);
    }

    /** @return list<array{0: float, 1: float}> */
    public function between(string $from, string $to): array
    {
        return $this->lines["{$from}-{$to}"] ?? throw new RuntimeException("Trajet de démonstration inconnu : {$from}-{$to}");
    }

    /** @return list<string> Où l'on peut aller depuis `$from`. */
    public function from(string $from): array
    {
        return array_values(array_map(
            static fn (string $key): string => substr($key, strlen($from) + 1),
            array_filter(array_keys($this->lines), static fn (string $key): bool => str_starts_with($key, "{$from}-")),
        ));
    }

    public static function record(OamClient $oam): int
    {
        $lines = [];
        foreach (Places::pairs() as [$from, $to]) {
            $route = $oam->directions(Places::ALL[$from], Places::ALL[$to], mode: 'driving')->data->routes[0];
            $lines["{$from}-{$to}"] = array_map(
                static fn (array $pair): array => [round($pair[0], 5), round($pair[1], 5)],
                $route->geometry['coordinates'],
            );
        }
        @mkdir(dirname(database_path(self::FILE)), recursive: true);
        ini_set('serialize_precision', '-1');
        file_put_contents(database_path(self::FILE), json_encode($lines, JSON_THROW_ON_ERROR)."\n");

        return count($lines);
    }
}
