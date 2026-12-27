<?php

declare(strict_types=1);

namespace App\Models;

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
 * @property string|null $driver_id
 * @property CarbonImmutable $started_at
 * @property CarbonImmutable $ended_at
 * @property bool $is_open
 * @property Coordinate $start_location
 * @property Coordinate $end_location
 * @property string|null $start_place
 * @property string|null $end_place
 * @property int $raw_distance_m
 * @property int|null $matched_distance_m
 * @property array<array-key, mixed>|null $matched_lines
 * @property string $matching
 * @property int $moving_seconds
 * @property int $paused_seconds
 * @property int $max_speed_kmh
 * @property int $points_count
 */
class Trip extends Model
{
    use BelongsToOrganization, HasUuids;

    public $timestamps = false;

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'started_at' => 'immutable_datetime',
            'ended_at' => 'immutable_datetime',
            'is_open' => 'boolean',
            'start_location' => Point::class,
            'end_location' => Point::class,
            'matched_lines' => 'array',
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

    public function distance(): int
    {
        return $this->matched_distance_m ?? $this->raw_distance_m;
    }

    /** @param  'start'|'end'  $side */
    public function place(string $side): string
    {
        return ($side === 'start' ? $this->start_place : $this->end_place)
            ?? ($this->matching === 'pending' ? 'nom du lieu à venir' : 'lieu sans nom');
    }

    /** Pourquoi le tracé montré est celui du GPS, et non celui des routes. */
    public function doubt(): ?string
    {
        return $this->is_open ? null : match ($this->matching) {
            'done' => null,
            'pending' => 'Tracé du GPS, pas encore posé sur les routes',
            'failed' => 'Tracé du GPS : le service de cartes n’a pas répondu, nouvel essai dans l’heure',
            default => 'Tracé du GPS : les routes connues ne le suivent pas assez',
        };
    }
}
