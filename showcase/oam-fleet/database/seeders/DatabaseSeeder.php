<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Demo\Day;
use App\Demo\Places;
use App\Enums\Role;
use App\Fleet\AssignDriver;
use App\Fleet\Fix;
use App\Fleet\Intake\PositionIntake;
use App\Fleet\Trips\TripBuilder;
use App\Jobs\LocateVehicle;
use App\Models\Alert;
use App\Models\Assignment;
use App\Models\Device;
use App\Models\Document;
use App\Models\Driver;
use App\Models\Incident;
use App\Models\Organization;
use App\Models\Trip;
use App\Models\User;
use App\Models\Vehicle;
use App\Models\VehicleState;
use App\Models\Zone;
use App\Tenancy\Tenancy;
use Carbon\CarbonImmutable;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;

/**
 * Deux organisations inventées et quatorze jours de route. Les positions
 * passent par la même porte que celles des vrais boîtiers : les trajets et
 * les alertes de la démonstration sont calculés, pas écrits à la main.
 */
final class DatabaseSeeder extends Seeder
{
    private const DAYS = 14;

    /** Nom, plaque, type, modèle, chauffeur, visites habituelles, vitesse visée. */
    private const FLEET = [
        ['Camion 1', 'BA 4821 MD', 'truck', 'Mercedes Actros', 'Moussa Traoré', ['koulikoro', 'moribabougou'], 53],
        ['Camion 2', 'BA 5107 MD', 'truck', 'Renault Kerax', 'Bakary Coulibaly', ['kati', 'aci'], 42],
        ['Fourgon Marché', 'BB 1190 MD', 'van', 'Toyota Hiace', 'Fatoumata Diarra', ['marche', 'badalabougou', 'kalaban'], 46],
        ['Fourgon Rive droite', 'BB 1734 MD', 'van', 'Renault Master', 'Ibrahim Keïta', ['faladie', 'kalaban', 'aeroport'], 48],
        ['Pick-up chantier', 'BC 2265 MD', 'car', 'Toyota Hilux', 'Oumar Sissoko', ['sebenikoro', 'aci'], 50],
        ['Navette aéroport', 'BC 3018 MD', 'bus', 'Toyota Coaster', 'Aminata Konaté', ['aeroport', 'hippodrome', 'aeroport'], 47],
        ['Moto coursier', 'M 7742 BK', 'motorcycle', 'Yamaha Crypton', 'Seydou Diallo', ['hippodrome', 'marche', 'aci', 'badalabougou'], 45],
        ['Tricycle 1', 'T 0916 BK', 'tricycle', 'Apsonic', 'Adama Sangaré', ['marche', 'hippodrome'], 32],
    ];

    public function run(Tenancy $tenancy, Day $days, PositionIntake $intake, TripBuilder $trips): void
    {
        if (! config('fleet.demo.allowed')) {
            $this->command->error('Données de démonstration refusées en production (ALLOW_DEMO=true pour les vouloir).');

            return;
        }
        if (User::query()->withoutGlobalScope('organization')->where('email', 'proprietaire@fleuve.example')->exists()) {
            $this->command->warn('La démonstration est déjà là. Pour repartir de zéro : php artisan migrate:fresh --seed');

            return;
        }
        config(['broadcasting.default' => 'null']);
        // La même démonstration à chaque fois.
        mt_srand(2026);
        Artisan::call('fleet:keep-positions');

        $river = $this->organization('Transports du Fleuve', [
            ['Awa Touré', 'proprietaire@fleuve.example', Role::Owner],
            ['Mamadou Cissé', 'gestion@fleuve.example', Role::Manager],
            ['Kadiatou Sidibé', 'repartition@fleuve.example', Role::Dispatcher],
            ['Jean Dembélé', 'lecture@fleuve.example', Role::Viewer],
        ]);
        $other = $this->organization('Kayes Logistique', [['Salif Doumbia', 'proprietaire@kayes.example', Role::Owner]]);

        $tenancy->as($river->id, function () use ($days, $intake, $trips): void {
            $this->zones();
            // Les tâches partiraient avant la fin : on refait les trajets ici, puis on laisse la file les nommer.
            $queue = Queue::getFacadeRoot();
            Queue::fake();
            foreach (self::FLEET as $index => $one) {
                $this->drive($one, $index, $days, $intake, $trips);
            }
            Queue::swap($queue);
            $this->paper();
            $this->incidents();
            Alert::query()->where('occurred_at', '<', now()->subHours(20))->update(['acknowledged_at' => now()->subHours(18), 'acknowledged_by' => User::query()->where('role', Role::Dispatcher)->value('id')]);
        });
        $tenancy->as($other->id, fn () => $this->vehicle(['Camion Kayes', 'BK 0007 MD', 'truck', 'Volvo FH', 'Yacouba Fofana', [], 40]));

        Artisan::call('fleet:finish-trips');
        foreach ($tenancy->everywhere(fn () => VehicleState::query()->get()) as $state) {
            LocateVehicle::dispatch($state->organization_id, $state->vehicle_id);
        }
        $this->command->info('Comptes : proprietaire@, gestion@, repartition@ et lecture@fleuve.example, proprietaire@kayes.example. Mot de passe : SEED_PASSWORD.');
        $this->command->info('« php artisan queue:work » donne maintenant un nom et un tracé à chaque trajet.');
    }

    /** @param  list<array{0: string, 1: string, 2: Role}>  $people */
    private function organization(string $name, array $people): Organization
    {
        $organization = Organization::query()->create(['name' => $name, 'is_demo' => true])->refresh();
        foreach ($people as [$person, $email, $role]) {
            User::query()->create(['organization_id' => $organization->id, 'name' => $person, 'email' => $email, 'password' => config('fleet.demo.password'), 'role' => $role]);
        }

        return $organization;
    }

    /** @param  array{0: string, 1: string, 2: string, 3: string, 4: string, 5: list<string>, 6: int}  $one */
    private function vehicle(array $one): Vehicle
    {
        [$name, $plate, $kind, $model, $person] = $one;
        $vehicle = Vehicle::query()->create(['name' => $name, 'plate' => $plate, 'kind' => $kind, 'model' => $model, 'year' => mt_rand(2014, 2024), 'is_demo' => true])->refresh();
        $driver = Driver::query()->create(['name' => $person, 'phone' => sprintf('+223 70 00 %02d %02d', mt_rand(0, 99), mt_rand(0, 99)), 'licence_number' => 'ML-'.mt_rand(100_000, 999_999), 'licence_expires_on' => now()->addDays(mt_rand(-20, 900)), 'is_demo' => true]);
        app(AssignDriver::class)($vehicle, $driver);
        Assignment::query()->where('vehicle_id', $vehicle->id)->update(['started_at' => now()->subDays(self::DAYS + 1)]);
        $device = new Device(['vehicle_id' => $vehicle->id, 'name' => 'Boîtier simulé', 'is_simulated' => true]);
        $device->renewToken();
        $device->save();

        return $vehicle;
    }

    /** @param  array{0: string, 1: string, 2: string, 3: string, 4: string, 5: list<string>, 6: int}  $one */
    private function drive(array $one, int $index, Day $days, PositionIntake $intake, TripBuilder $trips): void
    {
        $vehicle = $this->vehicle($one);
        $device = Device::query()->where('vehicle_id', $vehicle->id)->firstOrFail();
        [, , , , , $stops, $cruise] = $one;
        $now = CarbonImmutable::now();
        $first = null;
        foreach (range(self::DAYS - 1, 0) as $ago) {
            $midnight = $now->subDays($ago)->startOfDay();
            if ($midnight->isSunday() && $ago !== 0 && $index !== 5) {
                continue;
            }
            $morning = $midnight->addMinutes(390 + $index * 11 + mt_rand(0, 50));
            if ($morning >= $now) {
                continue;
            }
            $plan = $stops;
            mt_rand(0, 2) === 0 && shuffle($plan);
            $fixes = $days->fixes($morning, mt_rand(0, 3) === 0 ? [...$plan, ...$plan] : $plan, $cruise, $now->subMinutes(2));
            $first ??= $fixes[0]->at;
            foreach (array_chunk($fixes, 500) as $part) {
                $intake->receive($device, array_map(static fn (Fix $fix): array => [
                    'recorded_at' => $fix->at->toIso8601ZuluString(), 'latitude' => $fix->point->latitude, 'longitude' => $fix->point->longitude,
                    'speed' => $fix->speed, 'heading' => $fix->heading, 'ignition' => $fix->ignition, 'accuracy' => $fix->accuracy,
                ], $part));
            }
        }
        if ($first !== null) {
            $trips->rebuild($vehicle, $first);
            DB::table('vehicle_states')->where('vehicle_id', $vehicle->id)->update(['trips_from' => null]);
        }
        $this->command->line("  {$vehicle->name} : ".Trip::query()->where('vehicle_id', $vehicle->id)->count().' trajets');
    }

    private function zones(): void
    {
        $circle = static function (string $name, string $color, string $place, int $radius, bool $enter, bool $exit): void {
            [$latitude, $longitude] = Places::ALL[$place];
            Zone::query()->create(['name' => $name, 'color' => $color, 'shape' => 'circle', 'center' => [$latitude, $longitude], 'radius_m' => $radius,
                'area' => DB::raw("ST_Buffer('SRID=4326;POINT({$longitude} {$latitude})'::geography, {$radius}, 24)::geometry"),
                'alert_on_enter' => $enter, 'alert_on_exit' => $exit, 'source' => 'circle', 'is_demo' => true]);
        };
        $circle('Dépôt de Sotuba', 'petrol', 'sotuba', 350, false, false);
        $circle('Grand marché', 'ochre', 'marche', 450, true, false);
        $circle('Aéroport de Sénou', 'indigo', 'aeroport', 900, true, true);
        $circle('Client de Kati', 'leaf', 'kati', 500, true, true);
    }

    private function paper(): void
    {
        $limits = [['insurance', [-6, 12, 21, 90, 140, 200, 260, 310]], ['inspection', [45, -2, 150, 28, 75, 6, 210, 170]], ['road_tax', [120, 120, 120, 120, 120, 120, 120, 120]]];
        foreach (Vehicle::query()->orderBy('name')->get() as $index => $vehicle) {
            foreach ($limits as [$kind, $days]) {
                Document::query()->create(['vehicle_id' => $vehicle->id, 'kind' => $kind, 'number' => strtoupper(substr($kind, 0, 3)).'-'.mt_rand(10_000, 99_999), 'issued_on' => now()->addDays($days[$index] - 365), 'expires_on' => now()->addDays($days[$index]), 'is_demo' => true]);
            }
        }
        Artisan::call('fleet:remind-documents');
    }

    private function incidents(): void
    {
        $dispatcher = User::query()->where('role', Role::Dispatcher)->firstOrFail();
        $write = function (int $number, string $vehicle, string $kind, string $severity, string $status, string $title, string $description, string $place, string $where, int $hours, array $notes) use ($dispatcher): void {
            $when = now()->subHours($hours);
            $one = Vehicle::query()->with('assignment')->where('name', $vehicle)->firstOrFail();
            $incident = Incident::query()->create(['number' => $number, 'vehicle_id' => $one->id, 'driver_id' => $one->assignment?->driver_id, 'kind' => $kind, 'severity' => $severity, 'status' => $status, 'title' => $title, 'description' => $description, 'location' => Places::ALL[$place], 'place' => $where, 'occurred_at' => now()->subHours($hours), 'reported_by' => $dispatcher->id, 'created_at' => $when->addMinutes(12), 'closed_at' => $status === 'closed' ? now()->subHours($hours - 20) : null, 'is_demo' => true]);
            foreach ($notes as $index => [$body, $state]) {
                $incident->notes()->create(['organization_id' => $incident->organization_id, 'user_id' => $dispatcher->id, 'user_name' => $dispatcher->name, 'status' => $state, 'body' => $body, 'created_at' => $when->addHours(1 + $index * 18)]);
            }
        };
        $write(1, 'Camion 2', 'breakdown', 'high', 'closed', 'Alternateur en panne à Kati', 'Le camion ne redémarre plus chez le client.', 'kati', 'Kati', 150, [['Dépanneur appelé, il arrive vers 15 h.', 'working'], ['Alternateur changé, le camion est rentré.', 'closed']]);
        $write(2, 'Moto coursier', 'accident', 'medium', 'working', 'Accrochage avec un taxi au marché', 'Rétroviseur cassé, personne n’est blessé.', 'marche', 'Grand marché de Bamako', 30, [['Constat signé. Devis demandé pour le rétroviseur.', 'working']]);
        $write(3, 'Fourgon Rive droite', 'fine', 'low', 'open', 'Amende pour visite technique', 'La visite technique arrive à échéance.', 'faladie', 'Faladié', 5, []);
    }
}
