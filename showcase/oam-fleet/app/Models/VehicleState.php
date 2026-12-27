<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\Motion;
use App\Models\Casts\Point;
use App\Models\Concerns\BelongsToOrganization;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use OpenAfricaMaps\Laravel\Coordinate;

/**
 * La dernière position connue d'un véhicule, une ligne chacun : la carte ne lit que celle-ci.
 *
 * @property string $vehicle_id
 * @property string $organization_id
 * @property Coordinate $location
 * @property CarbonImmutable $recorded_at
 * @property CarbonImmutable $received_at
 * @property int $speed_kmh
 * @property int|null $heading
 * @property bool|null $ignition
 * @property Motion $motion
 * @property CarbonImmutable $motion_since
 * @property string|null $place
 * @property Coordinate|null $place_location
 * @property int $fast_points
 * @property CarbonImmutable|null $speeding_since
 * @property CarbonImmutable|null $silent_since
 * @property CarbonImmutable|null $trips_from
 */
class VehicleState extends Model
{
    use BelongsToOrganization;

    public $timestamps = false;

    public $incrementing = false;

    protected $primaryKey = 'vehicle_id';

    protected $keyType = 'string';

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'location' => Point::class,
            'place_location' => Point::class,
            'motion' => Motion::class,
            'ignition' => 'boolean',
            'recorded_at' => 'immutable_datetime',
            'received_at' => 'immutable_datetime',
            'motion_since' => 'immutable_datetime',
            'speeding_since' => 'immutable_datetime',
            'silent_since' => 'immutable_datetime',
            'trips_from' => 'immutable_datetime',
        ];
    }

    /** @return BelongsTo<Vehicle, $this> */
    public function vehicle(): BelongsTo
    {
        return $this->belongsTo(Vehicle::class);
    }
}
