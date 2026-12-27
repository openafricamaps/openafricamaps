<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Livewire\Live;
use App\Livewire\Zones;
use App\Models\Organization;
use App\Models\Zone;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Livewire\Features\SupportTesting\Testable;
use Livewire\Livewire;
use OpenAfricaMaps\Laravel\Exceptions\OamConnectionException;
use OpenAfricaMaps\Laravel\Facades\Oam;
use Tests\Support\Fleet;
use Tests\TestCase;

/** Le contour vient du navigateur : il peut être n'importe quoi. */
final class ZonesTest extends TestCase
{
    use RefreshDatabase;

    private Organization $organization;

    protected function setUp(): void
    {
        parent::setUp();
        Oam::fake();
        $this->organization = $this->organization();
        $this->actingAs($this->user($this->organization));
    }

    /** @param  array<string, mixed>|null  $circle */
    private function save(string $way, ?array $circle = null, mixed $shape = null): Testable
    {
        return Livewire::test(Zones::class)->set('name', 'Dépôt')->call('save', $way, $circle, $shape);
    }

    /** @param  list<array{0: float, 1: float}>  $ring */
    private static function ring(array $ring): array
    {
        return ['type' => 'Polygon', 'coordinates' => [$ring]];
    }

    public function test_un_cercle_a_la_bonne_surface(): void
    {
        $this->save('circle', ['latitude' => 12.65, 'longitude' => -8.0, 'radius' => 500])->assertHasNoErrors()->assertDispatched('zones-changed');
        $zone = Zone::query()->firstOrFail();
        $square = (float) DB::scalar('select ST_Area(area::geography) from zones');
        self::assertEqualsWithDelta(M_PI * 500 ** 2, $square, 12_000);
        self::assertSame(['circle', 500, 'circle'], [$zone->shape, $zone->radius_m, $zone->source]);
    }

    public function test_un_contour_qui_se_croise_est_repare(): void
    {
        $this->save('polygon', shape: self::ring([[-8.0, 12.6], [-7.98, 12.62], [-7.98, 12.6], [-8.0, 12.62], [-8.0, 12.6]]))->assertHasNoErrors();
        self::assertTrue(DB::scalar('select ST_IsValid(area) and ST_Area(area) > 0 from zones'));
    }

    public function test_les_formes_impossibles_sont_refusees_avec_une_phrase(): void
    {
        $shapes = [
            'rien' => null,
            'un point' => ['type' => 'Point', 'coordinates' => [-8, 12]],
            'des lettres' => self::ring([['a', 'b'], ['c', 'd'], ['e', 'f'], ['a', 'b']]),
            'ouvert' => self::ring([[-8, 12], [-7, 12]]),
            'hors du monde' => self::ring([[-200, 12], [-190, 12], [-190, 13], [-200, 12]]),
            'un pays' => self::ring([[-12, 10], [4, 10], [4, 25], [-12, 25], [-12, 10]]),
            'trois mètres' => self::ring([[-8, 12], [-7.99998, 12], [-7.99998, 12.00002], [-8, 12]]),
            'trop de points' => self::ring([...array_map(static fn (int $i): array => [-8 + cos($i / 500) / 100, 12 + sin($i / 500) / 100], range(0, 3140)), [-8 + 0.01, 12.0]]),
        ];
        foreach ($shapes as $name => $shape) {
            $errors = $this->save('polygon', shape: $shape)->errors();
            self::assertTrue($errors->has('shape'), $name);
        }
        foreach ([null, [], ['latitude' => 12, 'longitude' => 200, 'radius' => 100], ['latitude' => 12, 'longitude' => -8, 'radius' => 1], ['latitude' => 'x', 'longitude' => -8, 'radius' => 100]] as $circle) {
            $this->save('circle', $circle)->assertHasErrors('shape');
        }
        $this->save('kept')->assertHasErrors('shape');
        self::assertSame(0, Zone::query()->count());
    }

    public function test_changer_le_nom_garde_la_forme_et_changer_la_forme_oublie_les_presences(): void
    {
        $fleet = $this->in($this->organization, fn () => Fleet::in($this->organization, 'Alpha'));
        $seen = fn () => DB::table('zone_presences')->where('zone_id', $fleet->zone->id)->count();
        DB::table('zone_presences')->insert(['zone_id' => $fleet->zone->id, 'vehicle_id' => $fleet->vehicle->id, 'organization_id' => $this->organization->id, 'inside' => true, 'since' => now()]);
        $area = DB::scalar('select ST_AsEWKT(area) from zones');
        Livewire::test(Zones::class)->call('edit', $fleet->zone->id)->assertDispatched('zone-editing')->set('name', 'Nouveau nom')->call('save', 'kept', null, null)->assertHasNoErrors();
        self::assertSame([1, $area, 'Nouveau nom'], [$seen(), DB::scalar('select ST_AsEWKT(area) from zones'), $fleet->zone->refresh()->name]);
        Livewire::test(Zones::class)->call('edit', $fleet->zone->id)->call('save', 'circle', ['latitude' => 12.7, 'longitude' => -8.0, 'radius' => 200], null)->assertHasNoErrors();
        self::assertSame(0, $seen());
        // L'alerte passée reste, sans sa zone.
        Livewire::test(Zones::class)->call('delete', $fleet->zone->id);
        self::assertSame(['Entrée : Zone Alpha', null], [$fleet->alert->refresh()->title, $fleet->alert->zone_id]);
    }

    public function test_sans_openafricamaps_les_quartiers_ne_cassent_rien(): void
    {
        // Le véhicule d'essai a parlé hier à 10 h : passé 24 h, il est « sans nouvelles » et la matrice n'est plus demandée.
        $this->travelTo(now()->startOfDay()->addHours(8));
        $down = new OamConnectionException('Le service ne répond pas');
        Oam::fake(['localities' => $down, 'locality' => $down, 'isochrone' => $down, 'autocomplete' => $down, 'matrix' => $down]);
        $this->in($this->organization, fn () => Fleet::in($this->organization, 'Alpha'));
        Livewire::test(Zones::class)->call('quarters', 'Missira')->assertReturned(null)->call('quarter', 'inconnu')->assertReturned(null)->call('reach', 12.65, -8.0, 10)->assertReturned(null);
        Livewire::test(Live::class)->call('suggest', 'Missira')->assertReturned(null)->call('nearest', 12.65, -8.0)->assertReturned(null);
    }
}
