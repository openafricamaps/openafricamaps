<?php

declare(strict_types=1);

namespace App\Tenancy;

use Closure;
use Illuminate\Support\Facades\Auth;

/**
 * L'organisation au nom de laquelle le code s'exécute : celle de la personne
 * connectée, ou celle qu'un boîtier, une tâche ou une commande a annoncée.
 *
 * Sans organisation, une requête ne trouve rien (voir `BelongsToOrganization`).
 */
final class Tenancy
{
    private ?string $id = null;

    private bool $everywhere = false;

    public function id(): ?string
    {
        return $this->id ?? Auth::user()?->organization_id;
    }

    public function isEverywhere(): bool
    {
        return $this->everywhere;
    }

    /**
     * @template T
     *
     * @param  Closure(): T  $work
     * @return T
     */
    public function as(string $organizationId, Closure $work): mixed
    {
        return $this->with($organizationId, false, $work);
    }

    /**
     * Pour les commandes qui parcourent toutes les organisations. Jamais dans une page.
     *
     * @template T
     *
     * @param  Closure(): T  $work
     * @return T
     */
    public function everywhere(Closure $work): mixed
    {
        return $this->with(null, true, $work);
    }

    /**
     * @template T
     *
     * @param  Closure(): T  $work
     * @return T
     */
    private function with(?string $id, bool $everywhere, Closure $work): mixed
    {
        $before = [$this->id, $this->everywhere];
        [$this->id, $this->everywhere] = [$id, $everywhere];
        try {
            return $work();
        } finally {
            [$this->id, $this->everywhere] = $before;
        }
    }
}
