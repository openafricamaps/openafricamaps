<?php

declare(strict_types=1);

namespace App\Enums;

enum IncidentStatus: string
{
    case Open = 'open';
    case Working = 'working';
    case Closed = 'closed';

    public function label(): string
    {
        return match ($this) {
            self::Open => 'À traiter',
            self::Working => 'En cours',
            self::Closed => 'Clos',
        };
    }
}
