<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Fleet\Alerts\SpeedWatch;
use App\Fleet\Zones\ZoneGate;
use PHPUnit\Framework\TestCase;

final class WatchesTest extends TestCase
{
    public function test_gare_sur_le_bord_il_ne_change_pas_d_avis(): void
    {
        $inside = ZoneGate::isInside(-60, false);
        self::assertTrue($inside);
        foreach ([8, -5, 14, -12, 11] as $edge) {
            $inside = ZoneGate::isInside($edge, $inside);
            self::assertTrue($inside);
        }
        self::assertFalse(ZoneGate::isInside(16, $inside));
    }

    public function test_une_position_imprecise_demande_une_marge_plus_large(): void
    {
        self::assertTrue(ZoneGate::isInside(-20, false, accuracy: 5));
        self::assertFalse(ZoneGate::isInside(-20, false, accuracy: 35));
        // Même très mauvaise, elle ne bloque pas une petite zone.
        self::assertTrue(ZoneGate::isInside(-45, false, accuracy: 300));
    }

    public function test_un_exces_de_vitesse_fait_une_alerte(): void
    {
        $watch = new SpeedWatch(0, false);
        $raised = array_map(static fn (int $speed): bool => $watch->see($speed, 80), [84, 90, 88, 95, 82, 92, 79, 91, 93]);

        // 84 est dans la marge ; 82 est encore au-dessus de la limite : le même excès continue.
        self::assertSame([false, false, true, false, false, false, false, false, true], $raised);
    }

    public function test_une_seule_position_rapide_est_un_bruit(): void
    {
        $watch = new SpeedWatch(0, false);

        self::assertFalse($watch->see(140, 80));
        self::assertFalse($watch->see(60, 80));
        self::assertFalse($watch->see(140, 80));
    }
}
