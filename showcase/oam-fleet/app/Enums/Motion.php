<?php

declare(strict_types=1);

namespace App\Enums;

/** Ce que dit la dernière position. « Hors ligne » se déduit de son âge. */
enum Motion: string
{
    case Moving = 'moving';
    case Idling = 'idling';
    case Stopped = 'stopped';

    public function label(): string
    {
        return match ($this) {
            self::Moving => 'Roule',
            self::Idling => 'Au ralenti',
            self::Stopped => 'Arrêté',
        };
    }
}
