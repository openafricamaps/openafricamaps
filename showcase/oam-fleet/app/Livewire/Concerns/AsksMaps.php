<?php

declare(strict_types=1);

namespace App\Livewire\Concerns;

use Closure;
use OpenAfricaMaps\Laravel\Exceptions\OamException;

trait AsksMaps
{
    /**
     * Une panne d'OpenAfricaMaps donne `null`, que l'écran explique, et non une page d'erreur.
     *
     * @template T
     *
     * @param  Closure(): T  $question
     * @return T|null
     */
    private function ask(Closure $question): mixed
    {
        try {
            return $question();
        } catch (OamException $error) {
            report($error);

            return null;
        }
    }
}
