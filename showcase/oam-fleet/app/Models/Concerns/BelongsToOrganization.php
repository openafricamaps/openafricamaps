<?php

declare(strict_types=1);

namespace App\Models\Concerns;

use App\Models\Organization;
use App\Tenancy\Tenancy;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use LogicException;

/**
 * Toute lecture est limitée à l'organisation courante, et toute création la
 * reçoit. Sans organisation, rien n'est lu : un oubli se voit, il ne fuit pas.
 */
trait BelongsToOrganization
{
    public static function bootBelongsToOrganization(): void
    {
        static::addGlobalScope('organization', function (Builder $query): void {
            $tenancy = app(Tenancy::class);
            if ($tenancy->isEverywhere()) {
                return;
            }
            $id = $tenancy->id();
            $id === null
                ? $query->whereRaw('false')
                : $query->where($query->getModel()->qualifyColumn('organization_id'), $id);
        });

        static::creating(function (self $model): void {
            $model->organization_id ??= app(Tenancy::class)->id()
                ?? throw new LogicException('Aucune organisation pour créer '.static::class);
        });
    }

    /** @return BelongsTo<Organization, $this> */
    public function organization(): BelongsTo
    {
        return $this->belongsTo(Organization::class);
    }
}
