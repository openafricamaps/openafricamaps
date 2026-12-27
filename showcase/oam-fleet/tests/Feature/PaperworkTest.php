<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Enums\AlertType;
use App\Enums\IncidentStatus;
use App\Fleet\AssignDriver;
use App\Livewire\Devices;
use App\Livewire\Documents;
use App\Livewire\IncidentPage;
use App\Livewire\Incidents;
use App\Livewire\Vehicles;
use App\Models\Alert;
use App\Models\Attachment;
use App\Models\Document;
use App\Models\Driver;
use App\Models\Incident;
use App\Models\Organization;
use App\Models\Trip;
use App\Models\Vehicle;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Livewire\Livewire;
use OpenAfricaMaps\Laravel\Facades\Oam;
use Tests\Support\Fleet;
use Tests\TestCase;

/** Incidents, documents, boîtiers, et les tâches de chaque nuit. */
final class PaperworkTest extends TestCase
{
    use RefreshDatabase;

    private Organization $organization;

    private Fleet $fleet;

    protected function setUp(): void
    {
        parent::setUp();
        Oam::fake();
        Storage::fake();
        $this->organization = $this->organization();
        $this->fleet = $this->in($this->organization, fn () => Fleet::in($this->organization, 'Alpha'));
        $this->actingAs($this->user($this->organization));
    }

    public function test_un_incident_prend_le_numero_le_lieu_et_le_chauffeur_du_moment(): void
    {
        $this->travel(2)->hours();
        app(AssignDriver::class)($this->fleet->vehicle, Driver::query()->create(['name' => 'Autre'])->refresh());
        $this->travelBack();
        $this->travel(1)->hours();
        $form = Livewire::test(Incidents::class)->call('open')->set('vehicle_id', $this->fleet->vehicle->id)->set('title', 'Pneu éclaté')
            ->set('files', [UploadedFile::fake()->image('pneu.jpg')]);
        $form->call('save')->assertHasNoErrors()->assertRedirect();
        $incident = Incident::query()->where('number', 2)->firstOrFail();
        self::assertSame($this->fleet->driver->id, $incident->driver_id);
        self::assertEqualsWithDelta(12.65, $incident->location->latitude, 0.0001);
        self::assertNotNull($incident->place);
        Storage::assertExists($incident->attachments()->firstOrFail()->path);
    }

    public function test_un_fichier_deguise_et_une_date_a_venir_sont_refuses(): void
    {
        $form = Livewire::test(Incidents::class)->call('open')->set('vehicle_id', $this->fleet->vehicle->id)->set('title', 'Vol');
        // Un vrai envoi, où le type est lu dans le contenu, est fait dans `e2e/`.
        $form->set('files', [UploadedFile::fake()->createWithContent('photo.jpg', '<?php echo 1;')->mimeType('text/x-php')])->assertHasErrors('files.0')->assertSet('files', []);
        $form->set('occurred_at', now()->addDay()->format('Y-m-d\TH:i'))->call('save')->assertHasErrors('occurred_at');
        self::assertSame(1, Incident::query()->count());
        self::assertSame(1, Attachment::query()->count());
    }

    public function test_le_suivi_d_un_incident(): void
    {
        $page = Livewire::test(IncidentPage::class, ['incident' => $this->fleet->incident]);
        $page->call('note')->assertHasErrors('body');
        $page->set('body', 'Dépanneur appelé.')->call('note')->assertHasNoErrors()->assertSee('Dépanneur appelé.')->assertSet('body', '');
        $page->call('move', 'closed')->call('move', 'closed')->assertSee('Passe à « Clos »');
        self::assertSame([IncidentStatus::Closed, 2], [$this->fleet->incident->refresh()->status, $this->fleet->incident->notes()->count()]);
        self::assertNotNull($this->fleet->incident->closed_at);
        $page->call('move', 'open');
        self::assertNull($this->fleet->incident->refresh()->closed_at);
        $this->get('/incidents?etat=closed')->assertDontSee('Panne Alpha');
    }

    public function test_supprimer_un_document_supprime_son_fichier(): void
    {
        Storage::assertExists($this->fleet->attachment->path);
        Livewire::test(Documents::class)->call('delete', $this->fleet->document->id);
        Storage::assertMissing($this->fleet->attachment->path);
        $this->get("/fichiers/{$this->fleet->attachment->id}")->assertNotFound();
    }

    public function test_un_document_ne_finit_pas_avant_de_commencer(): void
    {
        Livewire::test(Documents::class)->call('open')->set('vehicle_id', $this->fleet->vehicle->id)->set('issued_on', '2026-05-01')->set('expires_on', '2026-04-01')
            ->call('save')->assertHasErrors('expires_on');
        self::assertSame(1, Document::query()->count());
    }

    public function test_un_rappel_a_trente_jours_a_sept_jours_puis_le_jour_meme(): void
    {
        $document = $this->fleet->document;
        $document->update(['expires_on' => now()->addDays(40)->toDateString()]);
        $titles = [];
        foreach (range(0, 45) as $day) {
            $this->travelTo(now()->startOfDay()->addHours(7)->addDays($day === 0 ? 0 : 1));
            $this->artisan('fleet:remind-documents');
        }
        $titles = Alert::query()->where('type', AlertType::Document)->orderBy('occurred_at')->pluck('title')->all();
        self::assertSame(['Assurance : expire dans 30 j', 'Assurance : expire dans 7 j', 'Assurance : expire aujourd’hui'], $titles);
    }

    public function test_un_vehicule_qui_se_tait_en_route_fait_une_alerte_et_une_seule(): void
    {
        $state = $this->fleet->vehicle->state()->firstOrFail();
        $state->update(['motion' => 'stopped', 'received_at' => now()->subHour()]);
        $this->artisan('fleet:check-silence');
        self::assertSame(0, Alert::query()->where('type', AlertType::Silence)->count());
        $state->update(['motion' => 'moving']);
        $this->artisan('fleet:check-silence');
        $this->artisan('fleet:check-silence');
        self::assertSame(1, Alert::query()->where('type', AlertType::Silence)->count());
        self::assertNotNull($state->refresh()->silent_since);
    }

    public function test_un_trajet_sans_nouvelles_se_ferme(): void
    {
        $trip = $this->fleet->trip;
        // Sans positions gardées, le trajet ne peut pas être refait : on en met.
        $at = $trip->started_at;
        $rows = [];
        foreach (range(0, 120) as $i) {
            $rows[] = ['organization_id' => $this->organization->id, 'vehicle_id' => $trip->vehicle_id, 'recorded_at' => $at->addSeconds($i * 20), 'received_at' => $at->addSeconds($i * 20), 'location' => DB::raw(sprintf("'SRID=4326;POINT(%f 12.65)'", -8 + $i * 0.002)), 'speed_kmh' => 40, 'ignition' => true];
        }
        DB::table('positions')->insert($rows);
        $trip->update(['is_open' => true, 'matching' => 'pending', 'ended_at' => $at->addMinutes(40)]);
        $this->artisan('fleet:close-trips')->assertSuccessful();
        $closed = Trip::query()->where('vehicle_id', $trip->vehicle_id)->firstOrFail();
        self::assertFalse($closed->is_open);
        self::assertTrue($closed->ended_at->equalTo($at->addSeconds(2400)));
    }

    public function test_les_positions_trop_vieilles_partent_selon_l_organisation(): void
    {
        $other = $this->organization('Autre', ['retention_days' => 400]);
        $this->organization->update(['retention_days' => 30]);
        $theirs = $this->vehicle($other);
        foreach ([[$this->organization, $this->fleet->vehicle, 20], [$this->organization, $this->fleet->vehicle, 32], [$other, $theirs, 32]] as [$who, $vehicle, $days]) {
            DB::table('positions')->insert(['organization_id' => $who->id, 'vehicle_id' => $vehicle->id, 'recorded_at' => now()->subDays($days), 'received_at' => now(), 'location' => DB::raw("'SRID=4326;POINT(-8 12)'"), 'speed_kmh' => 0]);
        }
        $this->artisan('fleet:keep-positions')->assertSuccessful();
        self::assertSame([1, 1], [DB::table('positions')->where('organization_id', $this->organization->id)->count(), DB::table('positions')->where('organization_id', $other->id)->count()]);
    }

    public function test_un_jeton_neuf_remplace_l_ancien(): void
    {
        [$device, $old] = $this->device($this->vehicle($this->organization, 'BB 1 MD'));
        $new = Livewire::test(Devices::class)->call('renew', $device->id)->get('token');
        self::assertNotSame($old, $new);
        self::assertStringNotContainsString($new, $device->refresh()->toJson());
        $this->withToken($old)->getJson('/api/v1/device')->assertUnauthorized();
        $this->withToken($new)->getJson('/api/v1/device')->assertOk();
    }

    public function test_deux_vehicules_n_ont_pas_la_meme_plaque(): void
    {
        $form = Livewire::test(Vehicles::class)->call('add')->set('form.name', 'Double')->set('form.plate', ' alpha ')->set('form.kind', 'van');
        $form->call('save')->assertHasErrors('form.plate');
        $form->set('form.plate', 'BB 99 MD')->call('save')->assertHasNoErrors();
        self::assertSame(2, Vehicle::query()->count());
        // La même plaque chez un autre ne gêne personne.
        $this->vehicle($this->organization('Autre'), 'BB 99 MD');
        self::assertSame(2, Vehicle::query()->count());
    }
}
