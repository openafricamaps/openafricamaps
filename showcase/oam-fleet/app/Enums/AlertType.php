<?php

declare(strict_types=1);

namespace App\Enums;

enum AlertType: string
{
    case ZoneEnter = 'zone_enter';
    case ZoneExit = 'zone_exit';
    case Speeding = 'speeding';
    case Silence = 'silence';
    case Document = 'document';

    public function label(): string
    {
        return match ($this) {
            self::ZoneEnter => 'Entrée de zone',
            self::ZoneExit => 'Sortie de zone',
            self::Speeding => 'Vitesse',
            self::Silence => 'Silence du boîtier',
            self::Document => 'Échéance',
        };
    }

    /** Icône Heroicons. */
    public function icon(): string
    {
        return match ($this) {
            self::ZoneEnter => 'arrow-right-end-on-rectangle',
            self::ZoneExit => 'arrow-right-start-on-rectangle',
            self::Speeding => 'bolt',
            self::Silence => 'signal-slash',
            self::Document => 'document-text',
        };
    }
}
