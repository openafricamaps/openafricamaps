<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\Permission;
use App\Enums\Role;
use App\Models\Concerns\BelongsToOrganization;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;

/**
 * @property string $id
 * @property string $organization_id
 * @property string $name
 * @property string $email
 * @property string $password
 * @property Role $role
 * @property CarbonImmutable|null $suspended_at
 * @property CarbonImmutable|null $last_login_at
 * @property string|null $remember_token
 * @property CarbonImmutable|null $created_at
 * @property CarbonImmutable|null $updated_at
 */
#[Hidden(['password', 'remember_token'])]
class User extends Authenticatable
{
    use BelongsToOrganization, HasUuids, Notifiable;

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'password' => 'hashed',
            'role' => Role::class,
            'suspended_at' => 'immutable_datetime',
            'last_login_at' => 'immutable_datetime',
        ];
    }

    public function may(Permission $permission): bool
    {
        return $this->suspended_at === null && $this->role->allows($permission);
    }
}
