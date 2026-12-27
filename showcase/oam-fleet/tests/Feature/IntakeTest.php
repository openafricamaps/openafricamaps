<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Enums\AlertType;
use App\Enums\Motion;
use App\Events\AlertRaised;
use App\Events\VehicleMoved;
use App\Models\Alert;
use App\Models\Device;
use App\Models\Organization;
use App\Models\Trip;
use App\Models\Vehicle;
use App\Models\VehicleState;
use App\Models\Zone;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Testing\TestResponse;
use OpenAfricaMaps\Laravel\Facades\Oam;
use Tests\Support\Drive;
use Tests\TestCase;

final class IntakeTest extends TestCase
{
    use RefreshDatabase;

    private Organization $organization;

    private Vehicle $vehicle;

    private Device $device;

    private string $token;

    private CarbonImmutable $start;

    protected function setUp(): void
    {
        parent::setUp();
        Oam::fake();
        Event::fake([VehicleMoved::class, AlertRaised::class]);
        $this->organization = $this->organization();
        $this->vehicle = $this->vehicle($this->organization);
        [$this->device, $this->token] = $this->device($this->vehicle);
        $this->start = CarbonImmutable::now()->subHours(3)->startOfSecond();
    }

    /** @param  list<array<string, mixed>>  $rows */
    private function send(array $rows, ?string $token = null): TestResponse
    {
        return $this->withToken($token ?? $this->token)->postJson('/api/v1/positions', ['positions' => $rows]);
    }

    public function test_un_lot_deplace_le_vehicule_et_se_diffuse_une_fois(): void
    {
        $drive = (new Drive($this->start))->roll(300, 40);
        $this->send($drive->rows())->assertAccepted()->assertExactJson(['stored' => 20, 'duplicates' => 0, 'rejected' => []]);

        $state = $this->in($this->organization, fn () => VehicleState::query()->findOrFail($this->vehicle->id));
        self::assertSame(Motion::Moving, $state->motion);
        self::assertSame(40, $state->speed_kmh);
        self::assertEqualsWithDelta(end($drive->fixes)->point->longitude, $state->location->longitude, 0.000001);
        self::assertTrue($state->motion_since->equalTo($drive->fixes[0]->at));
        self::assertNotNull($state->place);
        Event::assertDispatched(VehicleMoved::class);
        self::assertNotNull($this->device->refresh()->last_seen_at);
    }

    public function test_le_meme_lot_envoye_deux_fois_ne_compte_qu_une_fois(): void
    {
        $rows = (new Drive($this->start))->roll(300, 40)->rows();
        $this->send($rows);
        $this->send([...$rows, $rows[0]])->assertJson(['stored' => 0, 'duplicates' => 21]);
        self::assertSame(20, DB::table('positions')->count());
    }

    public function test_les_positions_impossibles_sont_refusees_une_par_une(): void
    {
        $good = (new Drive($this->start))->roll(15, 40)->rows()[0];
        $this->send([
            $good,
            [...$good, 'recorded_at' => now()->addHour()->toIso8601String()],
            [...$good, 'recorded_at' => now()->subYear()->toIso8601String()],
            [...$good, 'recorded_at' => now()->subMinute()->toIso8601String(), 'accuracy' => 900],
            [...$good, 'recorded_at' => now()->subMinutes(2)->toIso8601String(), 'latitude' => 0, 'longitude' => 0],
        ])->assertJson(['stored' => 1, 'rejected' => [
            ['index' => 1, 'reason' => 'in_future'], ['index' => 2, 'reason' => 'too_old'],
            ['index' => 3, 'reason' => 'inaccurate'], ['index' => 4, 'reason' => 'no_position'],
        ]]);
    }

    public function test_un_jeton_inconnu_ou_revoque_est_refuse(): void
    {
        $rows = (new Drive($this->start))->roll(15, 40)->rows();
        $this->send($rows, 'oamf_faux')->assertUnauthorized();
        $this->device->forceFill(['revoked_at' => now()])->save();
        $this->send($rows)->assertUnauthorized()->assertJson(['code' => 'UNKNOWN_DEVICE']);
        self::assertSame(0, DB::table('positions')->count());
    }

    public function test_des_positions_en_retard_completent_le_trajet_sans_reculer_le_vehicule(): void
    {
        $drive = (new Drive($this->start))->rest(120)->roll(900, 40)->rest(900);
        $rows = $drive->rows();
        // La coupure : le milieu du trajet arrive après la fin.
        $late = array_splice($rows, 20, 30);
        $this->send($rows);
        $before = $this->in($this->organization, fn () => VehicleState::query()->findOrFail($this->vehicle->id));
        Event::fake([VehicleMoved::class]);
        $this->send($late)->assertJson(['stored' => 30]);

        $after = $this->in($this->organization, fn () => VehicleState::query()->findOrFail($this->vehicle->id));
        self::assertTrue($before->recorded_at->equalTo($after->recorded_at));
        Event::assertNotDispatched(VehicleMoved::class);

        $trips = $this->in($this->organization, fn () => Trip::query()->get());
        self::assertCount(1, $trips);
        self::assertEqualsWithDelta(10_000, $trips[0]->raw_distance_m, 150);
    }

    public function test_les_trajets_ne_dependent_pas_de_l_ordre_d_arrivee(): void
    {
        $rows = (new Drive($this->start))->rest(60)->roll(600, 40)->rest(480)->roll(600, -30)->rest(600)->rows();
        $read = fn (): array => $this->in($this->organization, fn () => Trip::query()->orderBy('started_at')
            ->get(['started_at', 'ended_at', 'raw_distance_m', 'moving_seconds'])->toArray());
        $this->send($rows);
        $straight = $read();
        self::assertCount(2, $straight);

        DB::table('positions')->delete();
        DB::table('trips')->delete();
        mt_srand(7);
        $parts = array_chunk($rows, 12);
        shuffle($parts);
        foreach ($parts as $part) {
            $this->send($part)->assertAccepted();
        }
        self::assertEquals($straight, $read());
    }

    private function circle(int $meters, int $radius): Zone
    {
        return $this->in($this->organization, function () use ($meters, $radius): Zone {
            $center = Drive::point($meters);

            return Zone::query()->create([
                'name' => 'Dépôt', 'color' => 'petrol', 'shape' => 'circle', 'center' => $center, 'radius_m' => $radius,
                'area' => DB::raw("ST_Buffer('SRID=4326;POINT({$center->longitude} {$center->latitude})'::geography, {$radius})::geometry"),
            ])->refresh();
        });
    }

    public function test_entrer_et_sortir_d_une_zone_fait_deux_alertes(): void
    {
        $zone = $this->circle(2000, 300);
        $this->send((new Drive($this->start))->roll(360, 40)->rows());

        $alerts = $this->in($this->organization, fn () => Alert::query()->orderBy('occurred_at')->get());
        self::assertSame([AlertType::ZoneEnter, AlertType::ZoneExit], $alerts->pluck('type')->all());
        self::assertSame('Entrée : Dépôt', $alerts[0]->title);
        self::assertSame($zone->id, $alerts[0]->zone_id);
        Event::assertDispatchedTimes(AlertRaised::class, 2);
    }

    public function test_une_zone_en_polygone_et_un_vehicule_non_surveille(): void
    {
        $ring = [[Drive::point(1500)->longitude, 12.64], [Drive::point(2500)->longitude, 12.64], [Drive::point(2500)->longitude, 12.66], [Drive::point(1500)->longitude, 12.66], [Drive::point(1500)->longitude, 12.64]];
        $other = $this->vehicle($this->organization, 'BB 0002 MD');
        $this->in($this->organization, function () use ($ring, $other): void {
            $make = fn (string $name): Zone => Zone::query()->create([
                'name' => $name, 'color' => 'petrol', 'shape' => 'polygon',
                'area' => DB::raw("ST_SetSRID(ST_GeomFromGeoJSON('".json_encode(['type' => 'Polygon', 'coordinates' => [$ring]])."'), 4326)"),
            ]);
            $make('Marché');
            $make('Réservée')->vehicles()->attach($other->id, ['organization_id' => $this->organization->id]);
        });
        $this->send((new Drive($this->start))->roll(420, 40)->rows());

        $titles = $this->in($this->organization, fn () => Alert::query()->orderBy('occurred_at')->pluck('title')->all());
        self::assertSame(['Entrée : Marché', 'Sortie : Marché'], $titles);
    }

    public function test_gare_au_bord_d_une_zone_aucune_alerte(): void
    {
        $this->circle(300, 300);
        // À 5 m du bord, avec douze mètres de bruit, pendant deux heures.
        $drive = new Drive($this->start);
        $drive->x = 5;
        $this->send($drive->rest(7200, noise: 12)->rows());
        self::assertSame(0, $this->in($this->organization, fn () => Alert::query()->count()));
    }

    public function test_un_exces_de_vitesse_sur_deux_lots_fait_une_seule_alerte(): void
    {
        $rows = (new Drive($this->start))->roll(60, 50)->roll(300, 98)->rows();
        foreach (array_chunk($rows, 6) as $part) {
            $this->send($part);
        }
        $alerts = $this->in($this->organization, fn () => Alert::query()->get());
        self::assertSame(['98 km/h, limite 80'], $alerts->pluck('title')->all());
    }

    public function test_sans_temps_reel_le_boitier_n_a_pas_d_erreur(): void
    {
        Event::swap($this->app->make('events'));
        config(['broadcasting.default' => 'reverb', 'broadcasting.connections.reverb.options.port' => 1]);
        $this->send((new Drive($this->start))->roll(60, 40)->rows())->assertAccepted();
    }
}
