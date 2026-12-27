<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Enums\Role;
use App\Livewire;
use App\Models\Alert;
use App\Models\Device;
use App\Models\Document;
use App\Models\Driver;
use App\Models\Incident;
use App\Models\Trip;
use App\Models\User;
use App\Models\Vehicle;
use App\Models\Zone;
use App\Tenancy\Tenancy;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Broadcast;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Livewire\Livewire as Screens;
use OpenAfricaMaps\Laravel\Facades\Oam;
use Tests\Support\Fleet;
use Tests\TestCase;

/** Deux organisations : aucune ne voit, ne touche ni ne devine ce qui est à l'autre. */
final class IsolationTest extends TestCase
{
    use RefreshDatabase;

    private Fleet $ours;

    private Fleet $theirs;

    private User $user;

    private User $stranger;

    protected function setUp(): void
    {
        parent::setUp();
        Oam::fake();
        Storage::fake();
        [$one, $two] = [$this->organization('Une'), $this->organization('Deux')];
        $this->ours = $this->in($one, fn () => Fleet::in($one, 'Alpha'));
        $this->theirs = $this->in($two, fn () => Fleet::in($two, 'Omega'));
        $this->user = $this->user($one);
        $this->stranger = $this->user($two, Role::Viewer);
        $this->actingAs($this->user);
    }

    public function test_aucune_page_ne_montre_l_autre_organisation(): void
    {
        foreach (['/', '/historique', '/alertes', '/incidents', '/vehicules', '/chauffeurs', '/zones', '/echeances', '/statistiques', '/statistiques.csv', '/equipe', '/boitiers', '/journal'] as $page) {
            $answer = $this->get($page)->assertOk();
            $content = $page === '/statistiques.csv' ? $answer->streamedContent() : (string) $answer->getContent();
            self::assertStringNotContainsString('Omega', $content, $page);
            self::assertStringNotContainsString($this->stranger->email, $content, $page);
        }
        $this->get('/vehicules')->assertSee('Camion Alpha');
    }

    public function test_une_adresse_devinee_donne_une_page_introuvable(): void
    {
        foreach (["/vehicules/{$this->theirs->vehicle->id}", "/incidents/{$this->theirs->incident->id}", "/fichiers/{$this->theirs->attachment->id}"] as $page) {
            $this->get($page)->assertNotFound();
        }
        $this->get("/historique?vehicule={$this->theirs->vehicle->id}")->assertOk()->assertDontSee('Omega');
        $this->get("/alertes?vehicule={$this->theirs->vehicle->id}&etat=all")->assertOk()->assertDontSee('Omega');
    }

    public function test_aucune_action_ne_prend_un_identifiant_d_ailleurs(): void
    {
        $refused = [
            'alerte' => fn () => Screens::test(Livewire\Alerts::class)->call('acknowledge', $this->theirs->alert->id),
            'alerte en direct' => fn () => Screens::test(Livewire\Live::class)->call('acknowledge', $this->theirs->alert->id),
            'véhicule' => fn () => Screens::test(Livewire\Vehicles::class)->call('edit', $this->theirs->vehicle->id),
            'chauffeur' => fn () => Screens::test(Livewire\Drivers::class)->call('open', $this->theirs->driver->id),
            'archive du chauffeur' => fn () => Screens::test(Livewire\Drivers::class)->call('archive', $this->theirs->driver->id),
            'affectation' => fn () => Screens::test(Livewire\VehiclePage::class, ['vehicle' => $this->ours->vehicle])->set('driverId', $this->theirs->driver->id)->call('assign'),
            'zone' => fn () => Screens::test(Livewire\Zones::class)->call('edit', $this->theirs->zone->id),
            'effacement de zone' => fn () => Screens::test(Livewire\Zones::class)->call('delete', $this->theirs->zone->id),
            'document' => fn () => Screens::test(Livewire\Documents::class)->call('open', $this->theirs->document->id),
            'effacement de document' => fn () => Screens::test(Livewire\Documents::class)->call('delete', $this->theirs->document->id),
            'jeton de boîtier' => fn () => Screens::test(Livewire\Devices::class)->call('renew', $this->theirs->device->id),
            'retrait de boîtier' => fn () => Screens::test(Livewire\Devices::class)->call('revoke', $this->theirs->device->id),
            'rôle' => fn () => Screens::test(Livewire\Team::class)->call('change', $this->stranger->id, 'owner'),
            'suspension' => fn () => Screens::test(Livewire\Team::class)->call('suspend', $this->stranger->id),
        ];
        foreach ($refused as $name => $action) {
            $this->assertAnswers(404, $action, $name);
        }
        foreach ([Livewire\Incidents::class, Livewire\Documents::class, Livewire\Devices::class] as $screen) {
            Screens::test($screen)->set('vehicle_id', $this->theirs->vehicle->id)->call('save')->assertHasErrors('vehicle_id');
        }
        $this->in($this->theirs->organization, function (): void {
            self::assertNull($this->theirs->alert->refresh()->acknowledged_at);
            self::assertNull($this->theirs->device->refresh()->revoked_at);
            self::assertNull($this->theirs->driver->refresh()->archived_at);
            self::assertTrue($this->theirs->zone->refresh()->exists && $this->theirs->document->refresh()->exists);
        });
        self::assertSame(Role::Viewer, $this->in($this->theirs->organization, fn () => $this->stranger->refresh())->role);
    }

    public function test_tout_traiter_ne_touche_que_nos_alertes(): void
    {
        Screens::test(Livewire\Alerts::class)->call('acknowledgeAll');
        self::assertNotNull($this->ours->alert->refresh()->acknowledged_at);
        self::assertNull($this->in($this->theirs->organization, fn () => $this->theirs->alert->refresh())->acknowledged_at);
    }

    public function test_une_zone_ne_surveille_pas_le_vehicule_d_un_autre(): void
    {
        Screens::test(Livewire\Zones::class)->set('name', 'Mixte')->set('vehicleIds', [$this->ours->vehicle->id, $this->theirs->vehicle->id])
            ->call('save', 'circle', ['latitude' => 12.6, 'longitude' => -8.0, 'radius' => 200], null)->assertHasNoErrors();
        self::assertSame([$this->ours->vehicle->id], Zone::query()->where('name', 'Mixte')->firstOrFail()->vehicles->modelKeys());
    }

    public function test_le_direct_est_reserve_aux_membres(): void
    {
        config(['broadcasting.default' => 'reverb', 'broadcasting.connections.reverb.key' => 'k', 'broadcasting.connections.reverb.secret' => 's', 'broadcasting.connections.reverb.app_id' => '1']);
        Broadcast::purge();
        require base_path('routes/channels.php');
        $ask = fn (string $id) => $this->post('/broadcasting/auth', ['socket_id' => '1.1', 'channel_name' => "private-organizations.{$id}"]);
        $ask($this->ours->organization->id)->assertOk();
        $ask($this->theirs->organization->id)->assertForbidden();
    }

    public function test_sans_organisation_les_modeles_refusent_de_repondre(): void
    {
        auth()->logout();
        app()->forgetInstance(Tenancy::class);
        app()->forgetScopedInstances();
        foreach ([Vehicle::class, Driver::class, Device::class, Zone::class, Trip::class, Alert::class, Incident::class, Document::class, User::class] as $model) {
            $refused = false;
            try {
                $refused = $model::query()->count() === 0;
            } catch (\LogicException|\RuntimeException) {
                $refused = true;
            }
            self::assertTrue($refused, "{$model} répond sans organisation");
        }
    }

    public function test_la_base_refuse_une_ligne_a_cheval(): void
    {
        $this->expectException(QueryException::class);
        DB::table('trips')->insert(['id' => (string) str()->uuid(), 'organization_id' => $this->ours->organization->id, 'vehicle_id' => $this->theirs->vehicle->id, 'started_at' => now(), 'ended_at' => now(), 'start_location' => DB::raw("'SRID=4326;POINT(0 0)'"), 'end_location' => DB::raw("'SRID=4326;POINT(0 0)'"), 'raw_distance_m' => 1, 'moving_seconds' => 1, 'paused_seconds' => 0, 'max_speed_kmh' => 1, 'points_count' => 2]);
    }
}
