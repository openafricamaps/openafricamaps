<?php

declare(strict_types=1);

namespace App\Enums;

enum DocumentKind: string
{
    case Insurance = 'insurance';
    case Inspection = 'inspection';
    case RoadTax = 'road_tax';
    case Registration = 'registration';
    case Other = 'other';

    public function label(): string
    {
        return match ($this) {
            self::Insurance => 'Assurance',
            self::Inspection => 'Visite technique',
            self::RoadTax => 'Vignette',
            self::Registration => 'Carte grise',
            self::Other => 'Autre document',
        };
    }
}
