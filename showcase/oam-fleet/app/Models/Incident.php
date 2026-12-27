<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\IncidentKind;
use App\Enums\IncidentSeverity;
use App\Enums\IncidentStatus;
use App\Models\Casts\Point;
use App\Models\Concerns\BelongsToOrganization;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\MorphMany;
use OpenAfricaMaps\Laravel\Coordinate;

/**
 * @property string $id
 * @property string $organization_id
 * @property int $number
 * @property string $vehicle_id
 * @property string|null $driver_id
 * @property IncidentKind $kind
 * @property IncidentSeverity $severity
 * @property IncidentStatus $status
 * @property string $title
 * @property string|null $description
 * @property Coordinate|null $location
 * @property string|null $place
 * @property CarbonImmutable $occurred_at
 * @property string|null $reported_by
 * @property CarbonImmutable|null $closed_at
 * @property bool $is_demo
 * @property CarbonImmutable|null $created_at
 * @property CarbonImmutable|null $updated_at
 */
class Incident extends Model
{
    use BelongsToOrganization, HasUuids;

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'kind' => IncidentKind::class,
            'severity' => IncidentSeverity::class,
            'status' => IncidentStatus::class,
            'location' => Point::class,
            'occurred_at' => 'immutable_datetime',
            'closed_at' => 'immutable_datetime',
            'is_demo' => 'boolean',
        ];
    }

    /** @return BelongsTo<Vehicle, $this> */
    public function vehicle(): BelongsTo
    {
        return $this->belongsTo(Vehicle::class);
    }

    /** @return BelongsTo<Driver, $this> */
    public function driver(): BelongsTo
    {
        return $this->belongsTo(Driver::class);
    }

    /** @return BelongsTo<User, $this> */
    public function reporter(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reported_by');
    }

    /** @return HasMany<IncidentNote, $this> */
    public function notes(): HasMany
    {
        return $this->hasMany(IncidentNote::class)->orderBy('created_at');
    }

    /** @return MorphMany<Attachment, $this> */
    public function attachments(): MorphMany
    {
        return $this->morphMany(Attachment::class, 'attachable');
    }
}
