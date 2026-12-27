<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Casts\Point;
use App\Models\Concerns\BelongsToOrganization;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use OpenAfricaMaps\Laravel\Coordinate;

/**
 * @property string $id
 * @property string $organization_id
 * @property string $name
 * @property string $color
 * @property string $shape
 * @property Coordinate|null $center
 * @property int|null $radius_m
 * @property string $area
 * @property string $source
 * @property bool $alert_on_enter
 * @property bool $alert_on_exit
 * @property bool $is_demo
 * @property CarbonImmutable|null $created_at
 * @property CarbonImmutable|null $updated_at
 */
class Zone extends Model
{
    use BelongsToOrganization, HasUuids;

    protected $guarded = [];

    protected $hidden = ['area'];

    protected function casts(): array
    {
        return [
            'center' => Point::class,
            'alert_on_enter' => 'boolean',
            'alert_on_exit' => 'boolean',
            'is_demo' => 'boolean',
        ];
    }

    /**
     * Les véhicules surveillés. Aucun choisi veut dire tous.
     *
     * @return BelongsToMany<Vehicle, $this>
     */
    public function vehicles(): BelongsToMany
    {
        return $this->belongsToMany(Vehicle::class)->withPivot('organization_id');
    }
}
