<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\AlertType;
use App\Models\Casts\Point;
use App\Models\Concerns\BelongsToOrganization;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use OpenAfricaMaps\Laravel\Coordinate;

/**
 * @property string $id
 * @property string $organization_id
 * @property string $vehicle_id
 * @property string|null $zone_id
 * @property AlertType $type
 * @property string $title
 * @property array<array-key, mixed>|null $details
 * @property Coordinate|null $location
 * @property string $fingerprint
 * @property CarbonImmutable $occurred_at
 * @property CarbonImmutable|null $acknowledged_at
 * @property string|null $acknowledged_by
 * @property CarbonImmutable $created_at
 */
class Alert extends Model
{
    use BelongsToOrganization, HasUuids;

    public const UPDATED_AT = null;

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'type' => AlertType::class,
            'details' => 'array',
            'location' => Point::class,
            'occurred_at' => 'immutable_datetime',
            'acknowledged_at' => 'immutable_datetime',
            'created_at' => 'immutable_datetime',
        ];
    }

    /** @return BelongsTo<Vehicle, $this> */
    public function vehicle(): BelongsTo
    {
        return $this->belongsTo(Vehicle::class);
    }

    /** @return BelongsTo<Zone, $this> */
    public function zone(): BelongsTo
    {
        return $this->belongsTo(Zone::class);
    }

    /** @return BelongsTo<User, $this> */
    public function acknowledger(): BelongsTo
    {
        return $this->belongsTo(User::class, 'acknowledged_by');
    }

    /** @return array<string, mixed> La même forme dans la page et dans le direct. */
    public function card(): array
    {
        return [
            'id' => $this->id,
            'type' => $this->type->value,
            'label' => $this->type->label(),
            'title' => $this->title,
            'vehicle' => $this->vehicle->only(['id', 'name', 'plate']),
            'at' => $this->occurred_at->getTimestampMs(),
        ];
    }

    public function acknowledge(User $user): void
    {
        if ($this->acknowledged_at === null) {
            $this->update(['acknowledged_at' => CarbonImmutable::now(), 'acknowledged_by' => $user->id]);
        }
    }
}
