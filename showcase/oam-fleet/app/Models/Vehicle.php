<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\VehicleKind;
use App\Models\Concerns\BelongsToOrganization;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Attributes\Scope;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

/**
 * @property string $id
 * @property string $organization_id
 * @property string $name
 * @property string $plate
 * @property VehicleKind $kind
 * @property string|null $model
 * @property int|null $year
 * @property int|null $speed_limit_kmh
 * @property bool $is_demo
 * @property CarbonImmutable|null $archived_at
 * @property CarbonImmutable|null $created_at
 * @property CarbonImmutable|null $updated_at
 */
class Vehicle extends Model
{
    use BelongsToOrganization, HasUuids;

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'kind' => VehicleKind::class,
            'is_demo' => 'boolean',
            'archived_at' => 'immutable_datetime',
        ];
    }

    /** @return HasOne<VehicleState, $this> */
    public function state(): HasOne
    {
        return $this->hasOne(VehicleState::class);
    }

    /** @return HasOne<Device, $this> */
    public function device(): HasOne
    {
        return $this->hasOne(Device::class)->whereNull('revoked_at');
    }

    /** @return HasOne<Assignment, $this> */
    public function assignment(): HasOne
    {
        return $this->hasOne(Assignment::class)->whereNull('ended_at');
    }

    /** @return HasMany<Assignment, $this> */
    public function assignments(): HasMany
    {
        return $this->hasMany(Assignment::class);
    }

    /** @return HasMany<Document, $this> */
    public function documents(): HasMany
    {
        return $this->hasMany(Document::class);
    }

    /** @return HasMany<Trip, $this> */
    public function trips(): HasMany
    {
        return $this->hasMany(Trip::class);
    }

    /** @param  Builder<$this>  $query */
    #[Scope]
    protected function active(Builder $query): void
    {
        $query->whereNull('archived_at');
    }

    public function speedLimit(): int
    {
        return $this->speed_limit_kmh ?? $this->organization->speed_limit_kmh;
    }
}
