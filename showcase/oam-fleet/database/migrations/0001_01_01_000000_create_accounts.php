<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement('create extension if not exists postgis');

        Schema::create('organizations', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->string('name', 80);
            $table->string('timezone', 40)->default('Africa/Bamako');
            // Au-dessus, une alerte de vitesse, sauf limite propre au véhicule.
            $table->unsignedSmallInteger('speed_limit_kmh')->default(80);
            // Sans nouvelle d'un véhicule en marche, une alerte de silence.
            $table->unsignedSmallInteger('silence_minutes')->default(15);
            $table->unsignedSmallInteger('retention_days')->default(180);
            $table->boolean('is_demo')->default(false);
            $table->timestampsTz();
        });

        Schema::create('users', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('organization_id')->constrained()->cascadeOnDelete();
            $table->string('name', 80);
            $table->string('email', 160)->unique();
            $table->string('password');
            $table->string('role', 20);
            $table->timestampTz('suspended_at')->nullable();
            $table->timestampTz('last_login_at')->nullable();
            $table->rememberToken();
            $table->timestampsTz();
            $table->unique(['id', 'organization_id']);
        });

        Schema::create('invitations', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('organization_id')->constrained()->cascadeOnDelete();
            $table->string('email', 160);
            $table->string('role', 20);
            $table->char('token_hash', 64)->unique();
            $table->foreignUuid('invited_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampTz('expires_at');
            $table->timestampsTz();
            $table->unique(['organization_id', 'email']);
        });

        Schema::create('password_reset_tokens', function (Blueprint $table): void {
            $table->string('email')->primary();
            $table->string('token');
            $table->timestampTz('created_at')->nullable();
        });

        Schema::create('sessions', function (Blueprint $table): void {
            $table->string('id')->primary();
            $table->uuid('user_id')->nullable()->index();
            $table->string('ip_address', 45)->nullable();
            $table->text('user_agent')->nullable();
            $table->longText('payload');
            $table->integer('last_activity')->index();
        });

        Schema::create('audit_logs', function (Blueprint $table): void {
            $table->id();
            $table->foreignUuid('organization_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('user_name', 80);
            $table->string('action', 60);
            $table->string('subject', 160)->nullable();
            $table->jsonb('details')->nullable();
            $table->ipAddress('ip')->nullable();
            $table->timestampTz('created_at');
            $table->index(['organization_id', 'id']);
        });
    }

    public function down(): void
    {
        foreach (['audit_logs', 'sessions', 'password_reset_tokens', 'invitations', 'users', 'organizations'] as $table) {
            Schema::dropIfExists($table);
        }
    }
};
