<?php

declare(strict_types=1);

namespace Tests\Support;

use App\Enums\Role;
use App\Fleet\AssignDriver;
use App\Models\Alert;
use App\Models\Attachment;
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
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

/** Une organisation avec une ligne de chaque sorte. */
final readonly class Fleet
{
    private function __construct(
        public Organization $organization,
        public Vehicle $vehicle,
        public Driver $driver,
        public Device $device,
        public Zone $zone,
        public Trip $trip,
        public Alert $alert,
        public Incident $incident,
        public Document $document,
        public Attachment $attachment,
    ) {}

    /** À appeler dans l'organisation. */
    public static function in(Organization $organization, string $name): self
    {
        $at = CarbonImmutable::now()->startOfDay()->subDay()->addHours(9);
        $vehicle = Vehicle::query()->create(['name' => "Camion {$name}", 'plate' => mb_strtoupper(mb_substr($name, 0, 12)), 'kind' => 'truck'])->refresh();
        $driver = Driver::query()->create(['name' => "Moussa {$name}", 'phone' => '+223 70 00 00 00', 'licence_expires_on' => now()->addDays(9)])->refresh();
        app(AssignDriver::class)($vehicle, $driver);
        $device = new Device(['vehicle_id' => $vehicle->id, 'name' => "Boîtier {$name}"]);
        $device->renewToken();
        $device->save();
        VehicleState::query()->create(['vehicle_id' => $vehicle->id, 'motion' => 'stopped', 'recorded_at' => $at->addHour(), 'received_at' => $at->addHour(), 'motion_since' => $at->addHour(), 'location' => [12.65, -8.0], 'speed_kmh' => 0, 'place' => "Dépôt {$name}"]);
        $zone = Zone::query()->create(['name' => "Zone {$name}", 'color' => 'petrol', 'shape' => 'circle', 'center' => [12.65, -8.0], 'radius_m' => 300, 'area' => DB::raw("ST_Buffer('SRID=4326;POINT(-8 12.65)'::geography, 300)::geometry"), 'source' => 'circle'])->refresh();
        $trip = Trip::query()->create(['vehicle_id' => $vehicle->id, 'driver_id' => $driver->id, 'started_at' => $at, 'ended_at' => $at->addHour(), 'start_location' => [12.65, -8.0], 'end_location' => [12.60, -7.95], 'start_place' => "Départ {$name}", 'raw_distance_m' => 12_300, 'moving_seconds' => 3000, 'paused_seconds' => 600, 'max_speed_kmh' => 64, 'points_count' => 180, 'is_open' => false, 'matching' => 'failed'])->refresh();
        $alert = Alert::query()->create(['vehicle_id' => $vehicle->id, 'zone_id' => $zone->id, 'type' => 'zone_enter', 'title' => "Entrée : Zone {$name}", 'occurred_at' => $at, 'fingerprint' => uniqid(), 'location' => [12.65, -8.0]])->refresh();
        $incident = Incident::query()->create(['number' => 1, 'vehicle_id' => $vehicle->id, 'driver_id' => $driver->id, 'kind' => 'breakdown', 'severity' => 'high', 'status' => 'open', 'title' => "Panne {$name}", 'occurred_at' => $at, 'location' => [12.65, -8.0]])->refresh();
        $document = Document::query()->create(['vehicle_id' => $vehicle->id, 'kind' => 'insurance', 'number' => "ASS-{$name}", 'expires_on' => now()->addDays(3)])->refresh();
        $path = "organizations/{$organization->id}/{$name}.pdf";
        Storage::put($path, "%PDF-1.4 {$name}");
        $attachment = $document->attachments()->create(['organization_id' => $organization->id, 'name' => "{$name}.pdf", 'path' => $path, 'mime' => 'application/pdf', 'size' => 20])->refresh();

        return new self($organization, $vehicle, $driver, $device, $zone, $trip, $alert, $incident, $document, $attachment);
    }

    public static function people(Organization $organization, Role $role): User
    {
        return User::query()->create(['organization_id' => $organization->id, 'name' => $role->label(), 'email' => uniqid().'@example.org', 'password' => 'motdepasse2026', 'role' => $role])->refresh();
    }
}
