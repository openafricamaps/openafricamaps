<?php

declare(strict_types=1);

namespace Tests;

use App\Enums\Role;
use App\Models\Device;
use App\Models\Organization;
use App\Models\User;
use App\Models\Vehicle;
use App\Tenancy\Tenancy;
use Closure;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Livewire\Features\SupportTesting\Testable;
use PHPUnit\Framework\AssertionFailedError;

abstract class TestCase extends BaseTestCase
{
    protected const PASSWORD = 'motdepasse2026';

    /** @param  array<string, mixed>  $with */
    protected function organization(string $name = 'Transports du Fleuve', array $with = []): Organization
    {
        // Relu : la base donne les réglages par défaut.
        return Organization::query()->create(['name' => $name, ...$with])->refresh();
    }

    protected function user(Organization $organization, Role $role = Role::Owner, ?string $email = null): User
    {
        return User::query()->create([
            'organization_id' => $organization->id,
            'name' => 'Awa '.$role->label(),
            'email' => $email ?? uniqid().'@example.org',
            'password' => self::PASSWORD,
            'role' => $role,
        ])->refresh();
    }

    /** @param  array<string, mixed>  $with */
    protected function vehicle(Organization $organization, string $plate = 'BA 1234 MD', array $with = []): Vehicle
    {
        return $this->in($organization, fn (): Vehicle => Vehicle::query()->create([
            'name' => "Camion {$plate}", 'plate' => $plate, 'kind' => 'truck', ...$with,
        ])->refresh());
    }

    /** @return array{Device, string} */
    protected function device(Vehicle $vehicle): array
    {
        $device = new Device(['organization_id' => $vehicle->organization_id, 'vehicle_id' => $vehicle->id, 'name' => 'Boîtier']);
        $token = $device->renewToken();
        $device->save();

        return [$device->refresh(), $token];
    }

    /**
     * @template T
     *
     * @param  Closure(): T  $work
     * @return T
     */
    protected function in(Organization $organization, Closure $work): mixed
    {
        return app(Tenancy::class)->as($organization->id, $work);
    }

    /** @param  Closure(): Testable  $action */
    protected function assertAnswers(int $status, Closure $action, string $name): void
    {
        try {
            $action()->assertStatus($status);
        } catch (AssertionFailedError $error) {
            self::fail("{$name} : {$error->getMessage()}");
        }
    }
}
