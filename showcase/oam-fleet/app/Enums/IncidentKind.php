<?php

declare(strict_types=1);

namespace App\Enums;

enum IncidentKind: string
{
    case Breakdown = 'breakdown';
    case Accident = 'accident';
    case Theft = 'theft';
    case Assault = 'assault';
    case Fine = 'fine';
    case Other = 'other';

    public function label(): string
    {
        return match ($this) {
            self::Breakdown => 'Panne',
            self::Accident => 'Accident',
            self::Theft => 'Vol',
            self::Assault => 'Agression',
            self::Fine => 'Contravention',
            self::Other => 'Autre',
        };
    }
}
