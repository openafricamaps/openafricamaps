<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Fleet\Fix;
use App\Fleet\Trips\TripCutter;
use Carbon\CarbonImmutable;
use PHPUnit\Framework\TestCase;
use Tests\Support\Drive;

final class TripCutterTest extends TestCase
{
    private CarbonImmutable $morning;

    protected function setUp(): void
    {
        $this->morning = CarbonImmutable::parse('2026-12-01 08:00:00');
    }

    public function test_un_vehicule_gare_dont_le_gps_tremble_ne_fait_aucun_trajet(): void
    {
        $drive = (new Drive($this->morning))->rest(4 * 3600, noise: 45);

        self::assertSame([], (new TripCutter)->cut($drive->fixes));
    }

    public function test_un_trajet_entre_deux_arrets(): void
    {
        $drive = (new Drive($this->morning))->rest(600)->roll(600, 36)->rest(900);
        $trips = (new TripCutter)->cut($drive->fixes);

        self::assertCount(1, $trips);
        self::assertEqualsWithDelta(6000, $trips[0]->meters, 90);
        self::assertSame(36, $trips[0]->maxSpeed);
        self::assertFalse($trips[0]->isOpen);
        // Il part après dix minutes d'arrêt, et s'arrête quand il ne quitte plus le même endroit.
        self::assertEqualsWithDelta(600, $this->morning->diffInSeconds($trips[0]->start()->at), 45);
        self::assertEqualsWithDelta(1200, $this->morning->diffInSeconds($trips[0]->end()->at), 45);
    }

    public function test_un_feu_rouge_est_une_pause_pas_une_arrivee(): void
    {
        $drive = (new Drive($this->morning))->rest(60)->roll(300, 40)->rest(120, noise: 3)->roll(300, 40)->rest(600);
        $trips = (new TripCutter)->cut($drive->fixes);

        self::assertCount(1, $trips);
        self::assertEqualsWithDelta(120, $trips[0]->pausedSeconds, 45);
    }

    public function test_un_long_arret_separe_deux_trajets(): void
    {
        $drive = (new Drive($this->morning))->rest(60)->roll(300, 40)->rest(420)->roll(300, -40)->rest(600);

        self::assertCount(2, (new TripCutter)->cut($drive->fixes));
    }

    public function test_un_long_silence_coupe_le_trajet_sans_inventer_de_route(): void
    {
        $drive = (new Drive($this->morning))->rest(60)->roll(300, 40);
        $drive->silence(3600);
        $drive->x += 20_000;
        $drive->roll(300, 40)->rest(600);
        $trips = (new TripCutter)->cut($drive->fixes);

        self::assertCount(2, $trips);
        self::assertLessThan(7500, $trips[0]->meters + $trips[1]->meters);
    }

    public function test_un_saut_impossible_du_gps_est_ignore(): void
    {
        $drive = (new Drive($this->morning))->rest(60)->roll(600, 36)->rest(600);
        $wrong = $drive->fixes[20];
        array_splice($drive->fixes, 21, 0, [new Fix($wrong->at->addSeconds(5), Drive::point(90_000), 36)]);

        self::assertEqualsWithDelta(6000, (new TripCutter)->cut($drive->fixes)[0]->meters, 90);
    }

    public function test_le_trajet_en_cours_reste_ouvert(): void
    {
        $drive = (new Drive($this->morning))->rest(60)->roll(600, 36);

        self::assertTrue((new TripCutter)->cut($drive->fixes, $drive->at->addMinute())[0]->isOpen);
        self::assertFalse((new TripCutter)->cut($drive->fixes, $drive->at->addHour())[0]->isOpen);
    }

    public function test_un_boitier_sans_vitesse_donne_quand_meme_un_trajet(): void
    {
        $drive = (new Drive($this->morning))->rest(60)->roll(600, 36)->rest(600);
        $fixes = array_map(static fn (Fix $fix): Fix => new Fix($fix->at, $fix->point), $drive->fixes);

        self::assertEqualsWithDelta(6000, (new TripCutter)->cut($fixes)[0]->meters, 200);
    }
}
