<?php

declare(strict_types=1);

namespace App\Fleet\Map;

use App\Enums\Motion;
use App\Models\VehicleState;
use Carbon\CarbonImmutable;

/** L'état montré : celui de la dernière position, sauf si elle est trop vieille. `live.js` suit la même règle. */
enum Presence: string
{
    case Moving = 'moving';
    case Idling = 'idling';
    case Stopped = 'stopped';
    case Silent = 'silent';
    case None = 'none';

    /** Un véhicule garé peut se taire longtemps : beaucoup de boîtiers dorment avec le moteur. */
    private const PARKED_MINUTES = 1440;

    public static function of(?VehicleState $state, int $silenceMinutes): self
    {
        if ($state === null) {
            return self::None;
        }
        $quiet = (CarbonImmutable::now()->getTimestamp() - $state->recorded_at->getTimestamp()) / 60;

        return $quiet > ($state->motion === Motion::Stopped ? self::PARKED_MINUTES : $silenceMinutes)
            ? self::Silent
            : self::from($state->motion->value);
    }

    public function label(): string
    {
        return match ($this) {
            self::Moving => 'Roule',
            self::Idling => 'Au ralenti',
            self::Stopped => 'Arrêté',
            self::Silent => 'Sans nouvelles',
            self::None => 'Jamais vu',
        };
    }

    /** La couleur Flux de l'état. La carte a les siennes, dans la même famille. */
    public function color(): string
    {
        return match ($this) {
            self::Moving => 'green',
            self::Idling => 'amber',
            self::Silent => 'red',
            self::Stopped, self::None => 'zinc',
        };
    }

    /** L'icône dit l'état sans la couleur. */
    public function icon(): string
    {
        return match ($this) {
            self::Moving => 'play',
            self::Idling => 'pause',
            self::Stopped => 'stop',
            self::Silent => 'signal-slash',
            self::None => 'question-mark-circle',
        };
    }
}
