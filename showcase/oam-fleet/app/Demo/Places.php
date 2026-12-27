<?php

declare(strict_types=1);

namespace App\Demo;

/** Les endroits où roule la flotte de démonstration : de vrais lieux de Bamako et de sa région. */
final class Places
{
    /** Le dépôt vient en premier. */
    public const ALL = [
        'sotuba' => [12.6603, -7.9311],
        'marche' => [12.6497, -7.9983],
        'aci' => [12.6362, -8.0261],
        'badalabougou' => [12.6207, -7.9886],
        'hippodrome' => [12.6622, -7.9812],
        'kalaban' => [12.5781, -7.9914],
        'faladie' => [12.5893, -7.9525],
        'aeroport' => [12.5412, -7.9482],
        'sebenikoro' => [12.6086, -8.0554],
        'moribabougou' => [12.6871, -7.8721],
        'kati' => [12.7461, -8.0713],
        'koulikoro' => [12.8627, -7.5599],
    ];

    public const DEPOT = 'sotuba';

    /**
     * Les trajets possibles : tout vers tout serait long à enregistrer, et peu vraisemblable.
     *
     * @return list<array{0: string, 1: string}>
     */
    public static function pairs(): array
    {
        $city = array_diff(array_keys(self::ALL), ['koulikoro', 'kati']);
        $pairs = [[self::DEPOT, 'koulikoro'], ['koulikoro', self::DEPOT], [self::DEPOT, 'kati'], ['kati', self::DEPOT], ['kati', 'aci'], ['aci', 'kati'], ['koulikoro', 'moribabougou'], ['moribabougou', 'koulikoro']];
        foreach ($city as $from) {
            foreach ($city as $to) {
                if ($from !== $to) {
                    $pairs[] = [$from, $to];
                }
            }
        }

        return $pairs;
    }
}
