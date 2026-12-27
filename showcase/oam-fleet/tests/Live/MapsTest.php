<?php

declare(strict_types=1);

namespace Tests\Live;

use App\Demo\Driving;
use App\Demo\Places as DemoPlaces;
use App\Demo\Roads;
use App\Fleet\Geo;
use App\Fleet\Map\Atlas;
use App\Fleet\Map\Places;
use App\Models\Organization;
use App\Models\Trip;
use App\Models\Vehicle;
use App\Models\VehicleState;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use OpenAfricaMaps\Laravel\Coordinate;
use Tests\TestCase;

/** Les vraies réponses d'OpenAfricaMaps, à Bamako. Lancer avec `php artisan test --testsuite=Live`. */
final class MapsTest extends TestCase
{
    use RefreshDatabase;

    private Organization $organization;

    private Vehicle $vehicle;

    protected function setUp(): void
    {
        parent::setUp();
        $this->organization = $this->organization();
        $this->actingAs($this->user($this->organization));
        $this->vehicle = $this->vehicle($this->organization);
    }

    private function parkAt(Vehicle $vehicle, string $place): void
    {
        VehicleState::query()->create(['vehicle_id' => $vehicle->id, 'motion' => 'stopped', 'recorded_at' => now(), 'received_at' => now(), 'motion_since' => now(), 'location' => DemoPlaces::ALL[$place], 'speed_kmh' => 0]);
    }

    public function test_un_trajet_recu_est_pose_sur_les_routes_et_ses_lieux_ont_un_nom(): void
    {
        mt_srand(7);
        [, $token] = $this->device($this->vehicle);
        $line = (new Roads)->between('sotuba', 'marche');
        $driving = new Driving($line, 45);
        $at = CarbonImmutable::now()->subHours(2)->startOfSecond();
        $rows = [];
        while (! $driving->isOver()) {
            $driving->advance(10);
            $fix = $driving->fix($at = $at->addSeconds(10));
            $rows[] = ['recorded_at' => $at->toIso8601ZuluString(), 'latitude' => $fix->point->latitude, 'longitude' => $fix->point->longitude, 'speed' => $fix->speed, 'ignition' => true, 'accuracy' => $fix->accuracy];
        }
        for ($i = 0; $i < 8; $i++) {
            $rows[] = [...end($rows), 'recorded_at' => ($at = $at->addMinute())->toIso8601ZuluString(), 'speed' => 0, 'ignition' => false];
        }
        foreach (array_chunk($rows, 500) as $part) {
            $this->withToken($token)->postJson('/api/v1/positions', ['positions' => $part])->assertAccepted();
        }

        $trip = Trip::query()->firstOrFail();
        self::assertSame('done', $trip->matching);
        $real = 0.0;
        for ($i = 1; $i < count($line); $i++) {
            $real += Geo::meters(new Coordinate($line[$i - 1][1], $line[$i - 1][0]), new Coordinate($line[$i][1], $line[$i][0]));
        }
        // La distance retrouvée ne s'écarte pas de 5 % de la route vraiment suivie.
        self::assertEqualsWithDelta($real, $trip->matched_distance_m, $real * 0.05);
        self::assertNotNull($trip->start_place);
        self::assertNotNull($trip->end_place);
    }

    public function test_chercher_un_lieu_commence_par_ceux_de_la_flotte(): void
    {
        $this->parkAt($this->vehicle, 'marche');
        // Sans tri, « aéroport » propose d'abord celui de Kidal, à 1 200 km.
        foreach (['Hippodrome', 'aéroport'] as $words) {
            $found = app(Places::class)->suggest($words);
            self::assertNotEmpty($found);
            self::assertLessThan(20_000, Geo::meters(new Coordinate($found[0]['latitude'], $found[0]['longitude']), new Coordinate(...DemoPlaces::ALL['marche'])), $words);
        }
    }

    public function test_un_quartier_donne_un_contour(): void
    {
        $this->parkAt($this->vehicle, 'marche');
        $places = app(Places::class);
        $found = $places->quarters('Missira');
        self::assertSame('Missira', $found[0]['name']);
        $shape = $places->quarter($found[0]['id'], $found[0]['name']);
        self::assertContains($shape['type'], ['Polygon', 'MultiPolygon']);
    }

    public function test_un_temps_de_trajet_donne_une_surface_qui_grandit(): void
    {
        $places = app(Places::class);
        $from = new Coordinate(...DemoPlaces::ALL['sotuba']);
        $wide = static function (array $shape): float {
            $ring = $shape['type'] === 'Polygon' ? $shape['coordinates'][0] : $shape['coordinates'][0][0];

            return max(array_column($ring, 0)) - min(array_column($ring, 0));
        };
        self::assertGreaterThan($wide($places->reach($from, 5)), $wide($places->reach($from, 15)));
    }

    public function test_le_plus_proche_par_la_route_vient_en_premier(): void
    {
        $this->parkAt($this->vehicle, 'aeroport');
        $near = $this->vehicle($this->organization, 'BB 1 MD');
        $this->parkAt($near, 'hippodrome');
        $found = app(Places::class)->nearestVehicles(new Coordinate(...DemoPlaces::ALL['marche']));
        self::assertSame([$near->id, $this->vehicle->id], array_column($found, 'id'));
        self::assertGreaterThan(1000, $found[0]['meters']);
    }

    public function test_un_point_a_un_nom(): void
    {
        self::assertNotNull(app(Atlas::class)->describe(new Coordinate(...DemoPlaces::ALL['badalabougou'])));
    }
}
