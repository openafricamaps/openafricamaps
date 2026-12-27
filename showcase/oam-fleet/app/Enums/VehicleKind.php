<?php

declare(strict_types=1);

namespace App\Enums;

use OpenAfricaMaps\Laravel\Enums\TransportMode;

enum VehicleKind: string
{
    case Motorcycle = 'motorcycle';
    case Tricycle = 'tricycle';
    case Car = 'car';
    case Van = 'van';
    case Truck = 'truck';
    case Bus = 'bus';

    public function label(): string
    {
        return match ($this) {
            self::Motorcycle => 'Moto',
            self::Tricycle => 'Tricycle',
            self::Car => 'Voiture',
            self::Van => 'Camionnette',
            self::Truck => 'Camion',
            self::Bus => 'Bus',
        };
    }

    /** Le mode de trajet demandé à OpenAfricaMaps. Sans moteur, il répond avec un trajet de voiture et le dit. */
    public function transportMode(): TransportMode
    {
        return match ($this) {
            self::Motorcycle => TransportMode::Motorcycle,
            self::Tricycle => TransportMode::Tricycle,
            self::Truck => TransportMode::Truck,
            default => TransportMode::Driving,
        };
    }
}
