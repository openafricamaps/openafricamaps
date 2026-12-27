<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\MorphTo;

/**
 * Un fichier privé : il n'a pas d'adresse publique, et passe toujours par `AttachmentController`.
 *
 * @property string $id
 * @property string $organization_id
 * @property string $attachable_type
 * @property string $attachable_id
 * @property string $name
 * @property string $path
 * @property string $mime
 * @property int $size
 * @property CarbonImmutable $created_at
 */
class Attachment extends Model
{
    use BelongsToOrganization, HasUuids;

    public const UPDATED_AT = null;

    protected $guarded = [];

    protected $hidden = ['path'];

    protected function casts(): array
    {
        return [
            'created_at' => 'immutable_datetime',
        ];
    }

    /** @return MorphTo<Model, $this> */
    public function attachable(): MorphTo
    {
        return $this->morphTo();
    }
}
