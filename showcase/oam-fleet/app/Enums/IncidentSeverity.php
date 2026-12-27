<?php

declare(strict_types=1);

namespace App\Enums;

enum IncidentSeverity: string
{
    case Low = 'low';
    case Medium = 'medium';
    case High = 'high';

    public function label(): string
    {
        return match ($this) {
            self::Low => 'Mineur',
            self::Medium => 'Sérieux',
            self::High => 'Grave',
        };
    }
}
