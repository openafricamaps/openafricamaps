<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\IncidentStatus;
use App\Models\Concerns\BelongsToOrganization;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

/**
 * @property string $id
 * @property string $organization_id
 * @property string $incident_id
 * @property string|null $user_id
 * @property string $user_name
 * @property IncidentStatus|null $status
 * @property string|null $body
 * @property CarbonImmutable $created_at
 */
class IncidentNote extends Model
{
    use BelongsToOrganization, HasUuids;

    public const UPDATED_AT = null;

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'status' => IncidentStatus::class,
            'created_at' => 'immutable_datetime',
        ];
    }
}
