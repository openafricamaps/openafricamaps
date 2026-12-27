<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Chaque lien entre deux objets d'une flotte porte aussi l'organisation : la base
 * elle-même refuse qu'un véhicule reçoive le chauffeur d'une autre organisation.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('vehicles', function (Blueprint $table): void {
            $this->owned($table);
            $table->string('name', 60);
            $table->string('plate', 20);
            $table->string('kind', 20);
            $table->string('model', 60)->nullable();
            $table->unsignedSmallInteger('year')->nullable();
            $table->unsignedSmallInteger('speed_limit_kmh')->nullable();
            $table->boolean('is_demo')->default(false);
            $table->timestampTz('archived_at')->nullable();
            $table->timestampsTz();
            $table->unique(['organization_id', 'plate']);
        });

        Schema::create('drivers', function (Blueprint $table): void {
            $this->owned($table);
            $table->string('name', 80);
            $table->string('phone', 20)->nullable();
            $table->string('licence_number', 40)->nullable();
            $table->date('licence_expires_on')->nullable();
            $table->boolean('is_demo')->default(false);
            $table->timestampTz('archived_at')->nullable();
            $table->timestampsTz();
        });

        Schema::create('assignments', function (Blueprint $table): void {
            $this->owned($table);
            $this->link($table, 'vehicle_id', 'vehicles');
            $this->link($table, 'driver_id', 'drivers');
            $table->timestampTz('started_at');
            $table->timestampTz('ended_at')->nullable();
            $table->index(['vehicle_id', 'started_at']);
        });
        // Un véhicule a un chauffeur à la fois, et un chauffeur un véhicule.
        DB::statement('create unique index assignments_vehicle_now on assignments (vehicle_id) where ended_at is null');
        DB::statement('create unique index assignments_driver_now on assignments (driver_id) where ended_at is null');

        Schema::create('devices', function (Blueprint $table): void {
            $this->owned($table);
            $this->link($table, 'vehicle_id', 'vehicles');
            $table->string('name', 60);
            // Le jeton n'est montré qu'une fois : la base n'en garde que l'empreinte.
            $table->char('token_hash', 64)->unique();
            $table->string('token_hint', 8);
            $table->boolean('is_simulated')->default(false);
            $table->timestampTz('last_seen_at')->nullable();
            $table->timestampTz('revoked_at')->nullable();
            $table->timestampsTz();
        });
        DB::statement('create unique index devices_vehicle_now on devices (vehicle_id) where revoked_at is null');

        $this->positions();

        Schema::create('vehicle_states', function (Blueprint $table): void {
            $table->uuid('vehicle_id')->primary();
            $table->uuid('organization_id')->index();
            $table->foreign(['vehicle_id', 'organization_id'])->references(['id', 'organization_id'])->on('vehicles')->cascadeOnDelete();
            $table->geometry('location', 'point', 4326);
            $table->timestampTz('recorded_at');
            $table->timestampTz('received_at');
            $table->unsignedSmallInteger('speed_kmh');
            $table->unsignedSmallInteger('heading')->nullable();
            $table->boolean('ignition')->nullable();
            $table->string('motion', 10);
            // Depuis quand ce mouvement ou cet arrêt dure.
            $table->timestampTz('motion_since');
            $table->string('place', 160)->nullable();
            $table->geometry('place_location', 'point', 4326)->nullable();
            // L'excès de vitesse en cours, pour n'en faire qu'une alerte.
            $table->unsignedSmallInteger('fast_points')->default(0);
            $table->timestampTz('speeding_since')->nullable();
            $table->timestampTz('silent_since')->nullable();
            // Les trajets sont à refaire à partir d'ici.
            $table->timestampTz('trips_from')->nullable();
        });

        Schema::create('trips', function (Blueprint $table): void {
            $this->owned($table);
            $this->link($table, 'vehicle_id', 'vehicles');
            $table->uuid('driver_id')->nullable();
            $table->timestampTz('started_at');
            $table->timestampTz('ended_at');
            $table->boolean('is_open')->default(false);
            $table->geometry('start_location', 'point', 4326);
            $table->geometry('end_location', 'point', 4326);
            $table->string('start_place', 160)->nullable();
            $table->string('end_place', 160)->nullable();
            // Mesurée sur les points reçus, puis sur les routes quand OpenAfricaMaps y arrive.
            $table->unsignedInteger('raw_distance_m');
            $table->unsignedInteger('matched_distance_m')->nullable();
            $table->jsonb('matched_lines')->nullable();
            $table->string('matching', 12)->default('pending');
            $table->unsignedInteger('moving_seconds');
            $table->unsignedInteger('paused_seconds');
            $table->unsignedSmallInteger('max_speed_kmh');
            $table->unsignedInteger('points_count');
            $table->unique(['vehicle_id', 'started_at']);
            $table->index(['organization_id', 'started_at']);
        });

        Schema::create('zones', function (Blueprint $table): void {
            $this->owned($table);
            $table->string('name', 60);
            $table->string('color', 12);
            $table->string('shape', 10);
            $table->geometry('center', 'point', 4326)->nullable();
            $table->unsignedInteger('radius_m')->nullable();
            $table->geometry('area', srid: 4326);
            // D'où vient le contour : dessin, quartier, temps de trajet.
            $table->string('source', 20)->default('drawn');
            $table->boolean('alert_on_enter')->default(true);
            $table->boolean('alert_on_exit')->default(true);
            $table->boolean('is_demo')->default(false);
            $table->timestampsTz();
            $table->spatialIndex('area');
        });

        Schema::create('vehicle_zone', function (Blueprint $table): void {
            $table->uuid('organization_id');
            $this->link($table, 'zone_id', 'zones');
            $this->link($table, 'vehicle_id', 'vehicles');
            $table->primary(['zone_id', 'vehicle_id']);
        });

        Schema::create('zone_presences', function (Blueprint $table): void {
            $table->uuid('organization_id');
            $this->link($table, 'zone_id', 'zones');
            $this->link($table, 'vehicle_id', 'vehicles');
            $table->boolean('inside');
            $table->timestampTz('since');
            $table->primary(['zone_id', 'vehicle_id']);
        });

        Schema::create('alerts', function (Blueprint $table): void {
            $this->owned($table);
            $this->link($table, 'vehicle_id', 'vehicles');
            $table->foreignUuid('zone_id')->nullable()->constrained()->nullOnDelete();
            $table->string('type', 20);
            $table->string('title', 160);
            $table->jsonb('details')->nullable();
            $table->geometry('location', 'point', 4326)->nullable();
            // Le même évènement, relu deux fois, ne fait pas deux alertes.
            $table->string('fingerprint', 160);
            $table->timestampTz('occurred_at');
            $table->timestampTz('acknowledged_at')->nullable();
            $table->foreignUuid('acknowledged_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampTz('created_at');
            $table->unique(['organization_id', 'fingerprint']);
            $table->index(['organization_id', 'occurred_at']);
            $table->index(['vehicle_id', 'occurred_at']);
        });

        Schema::create('incidents', function (Blueprint $table): void {
            $this->owned($table);
            $table->unsignedInteger('number');
            $this->link($table, 'vehicle_id', 'vehicles');
            $table->uuid('driver_id')->nullable();
            $table->foreign('driver_id')->references('id')->on('drivers')->nullOnDelete();
            $table->string('kind', 20);
            $table->string('severity', 10);
            $table->string('status', 12)->default('open');
            $table->string('title', 120);
            $table->text('description')->nullable();
            $table->geometry('location', 'point', 4326)->nullable();
            $table->string('place', 160)->nullable();
            $table->timestampTz('occurred_at');
            $table->foreignUuid('reported_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampTz('closed_at')->nullable();
            $table->boolean('is_demo')->default(false);
            $table->timestampsTz();
            $table->unique(['organization_id', 'number']);
        });

        Schema::create('incident_notes', function (Blueprint $table): void {
            $this->owned($table);
            $this->link($table, 'incident_id', 'incidents');
            $table->foreignUuid('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('user_name', 80);
            $table->string('status', 12)->nullable();
            $table->text('body')->nullable();
            $table->timestampTz('created_at');
        });

        Schema::create('documents', function (Blueprint $table): void {
            $this->owned($table);
            $this->link($table, 'vehicle_id', 'vehicles');
            $table->string('kind', 20);
            $table->string('number', 60)->nullable();
            $table->date('issued_on')->nullable();
            $table->date('expires_on')->nullable();
            $table->boolean('is_demo')->default(false);
            $table->timestampsTz();
            $table->index(['organization_id', 'expires_on']);
        });

        Schema::create('attachments', function (Blueprint $table): void {
            $this->owned($table);
            $table->uuidMorphs('attachable');
            $table->string('name', 160);
            $table->string('path', 160);
            $table->string('mime', 60);
            $table->unsignedInteger('size');
            $table->timestampTz('created_at');
        });
    }

    /**
     * Une partition par mois. Une flotte de cent véhicules écrit environ dix
     * millions de lignes par mois : on efface un vieux mois en retirant sa
     * partition, sans parcourir la table.
     */
    private function positions(): void
    {
        DB::statement(<<<'SQL'
            create table positions (
                vehicle_id uuid not null references vehicles (id) on delete cascade,
                organization_id uuid not null,
                recorded_at timestamptz not null,
                received_at timestamptz not null,
                location geometry(Point, 4326) not null,
                speed_kmh smallint not null,
                heading smallint,
                ignition boolean,
                accuracy_m smallint,
                primary key (vehicle_id, recorded_at)
            ) partition by range (recorded_at)
            SQL);
        DB::statement('create table positions_default partition of positions default');
    }

    private function owned(Blueprint $table): void
    {
        $table->uuid('id')->primary();
        $table->foreignUuid('organization_id')->constrained()->cascadeOnDelete();
        $table->unique(['id', 'organization_id']);
    }

    private function link(Blueprint $table, string $column, string $on): void
    {
        $table->uuid($column);
        $table->foreign([$column, 'organization_id'])->references(['id', 'organization_id'])->on($on)->cascadeOnDelete();
    }

    public function down(): void
    {
        foreach (['attachments', 'documents', 'incident_notes', 'incidents', 'alerts', 'zone_presences', 'vehicle_zone', 'zones', 'trips', 'vehicle_states', 'positions', 'devices', 'assignments', 'drivers', 'vehicles'] as $table) {
            DB::statement("drop table if exists {$table} cascade");
        }
    }
};
