<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Str;

/**
 * @property string $id
 * @property string $organization_id
 * @property string $vehicle_id
 * @property string $name
 * @property string $token_hash
 * @property string $token_hint
 * @property bool $is_simulated
 * @property CarbonImmutable|null $last_seen_at
 * @property CarbonImmutable|null $revoked_at
 * @property CarbonImmutable|null $created_at
 * @property CarbonImmutable|null $updated_at
 */
#[Hidden(['token_hash'])]
class Device extends Model
{
    use BelongsToOrganization, HasUuids;

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'is_simulated' => 'boolean',
            'last_seen_at' => 'immutable_datetime',
            'revoked_at' => 'immutable_datetime',
        ];
    }

    /** @return BelongsTo<Vehicle, $this> */
    public function vehicle(): BelongsTo
    {
        return $this->belongsTo(Vehicle::class);
    }

    /** Un nouveau jeton, à montrer une seule fois. */
    public function renewToken(): string
    {
        $token = 'oamf_'.Str::random(40);
        $this->token_hash = self::hash($token);
        $this->token_hint = substr($token, -4);

        return $token;
    }

    public static function hash(string $token): string
    {
        return hash('sha256', $token);
    }
}
