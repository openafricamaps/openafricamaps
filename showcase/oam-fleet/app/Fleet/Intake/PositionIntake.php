<?php

declare(strict_types=1);

namespace App\Fleet\Intake;

use App\Enums\AlertType;
use App\Enums\Motion;
use App\Events\AlertRaised;
use App\Events\VehicleMoved;
use App\Fleet\Alerts\AlertBook;
use App\Fleet\Alerts\SpeedWatch;
use App\Fleet\Fix;
use App\Fleet\Geo;
use App\Fleet\Zones\ZoneWatch;
use App\Jobs\LocateVehicle;
use App\Jobs\RebuildTrips;
use App\Models\Alert;
use App\Models\Casts\Point;
use App\Models\Device;
use App\Models\Vehicle;
use App\Models\VehicleState;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use OpenAfricaMaps\Laravel\Coordinate;

/**
 * Reçoit les positions d'un boîtier : en lot, en retard, en double ou dans le
 * désordre, comme un réseau instable les livre.
 *
 * Toutes sont gardées pour l'historique. Seules celles plus récentes que le
 * dernier état connu déplacent le véhicule et peuvent lever une alerte.
 */
final readonly class PositionIntake
{
    /** Au-delà, l'horloge du boîtier est fausse. */
    private const AHEAD_SECONDS = 300;

    /** Au-delà, la position ne veut plus rien dire. */
    private const WORST_ACCURACY = 500;

    /** Un boîtier parle toutes les quelques secondes : une reprise des trajets sert à plusieurs envois. */
    private const TRIPS_DELAY = 15;

    public function __construct(private ZoneWatch $zones, private AlertBook $alerts) {}

    /** @param  list<array<string, mixed>>  $rows  Validées par la requête. */
    public function receive(Device $device, array $rows): IntakeResult
    {
        $vehicle = $device->vehicle()->with('organization')->firstOrFail();
        $now = CarbonImmutable::now();
        [$fixes, $rejected] = $this->sort($rows, $now, $vehicle->organization->retention_days);
        $repeated = count($rows) - count($rejected) - count($fixes);

        $alerts = [];
        [$stored, $moved] = DB::transaction(function () use ($vehicle, $fixes, $now, &$alerts): array {
            $stored = $this->store($vehicle, $fixes, $now);
            // Un boîtier qui envoie deux lots à la fois ne fait pas deux alertes.
            $state = VehicleState::query()->lockForUpdate()->find($vehicle->id)
                ?? new VehicleState(['vehicle_id' => $vehicle->id, 'organization_id' => $vehicle->organization_id, 'fast_points' => 0]);
            $fresh = array_values(array_filter($fixes, static fn (Fix $fix): bool => ! $state->exists || $fix->at > $state->recorded_at));
            if ($fresh === []) {
                return [$stored, null];
            }
            $alerts = $this->watch($vehicle, $state, $fresh);

            return [$stored, $this->move($vehicle, $state, $fresh, $now)];
        });

        $device->forceFill(['last_seen_at' => $now])->save();
        if ($stored > 0) {
            // Des positions en retard font reculer cette date, jamais avancer.
            VehicleState::query()->whereKey($vehicle->id)->update(['trips_from' => DB::raw("least(trips_from, '{$fixes[0]->at->toIso8601ZuluString()}')")]);
            RebuildTrips::dispatch($vehicle->organization_id, $vehicle->id)->delay(self::TRIPS_DELAY);
        }
        if ($moved !== null) {
            $this->announce($vehicle, $moved, $alerts);
        }

        return new IntakeResult($stored, count($fixes) - $stored + $repeated, $rejected);
    }

    /**
     * @param  list<array<string, mixed>>  $rows
     * @return array{list<Fix>, list<array{index: int, reason: string}>}
     */
    private function sort(array $rows, CarbonImmutable $now, int $retentionDays): array
    {
        $fixes = [];
        $rejected = [];
        foreach ($rows as $index => $row) {
            $at = CarbonImmutable::parse($row['recorded_at'])->utc()->startOfSecond();
            $reason = match (true) {
                $at > $now->addSeconds(self::AHEAD_SECONDS) => 'in_future',
                $at < $now->subDays($retentionDays) => 'too_old',
                ($row['accuracy'] ?? 0) > self::WORST_ACCURACY => 'inaccurate',
                // Un boîtier sans satellite envoie souvent zéro, zéro : c'est dans le golfe de Guinée.
                abs($row['latitude']) < 0.01 && abs($row['longitude']) < 0.01 => 'no_position',
                default => null,
            };
            if ($reason !== null) {
                $rejected[] = ['index' => $index, 'reason' => $reason];

                continue;
            }
            $fixes[$at->getTimestamp()] ??= new Fix(
                at: $at,
                point: new Coordinate((float) $row['latitude'], (float) $row['longitude']),
                speed: (int) round($row['speed'] ?? 0),
                heading: isset($row['heading']) ? ((int) round($row['heading'])) % 360 : null,
                ignition: $row['ignition'] ?? null,
                accuracy: isset($row['accuracy']) ? (int) round($row['accuracy']) : null,
            );
        }
        ksort($fixes);

        return [array_values($fixes), $rejected];
    }

    /** @param  list<Fix>  $fixes */
    private function store(Vehicle $vehicle, array $fixes, CarbonImmutable $now): int
    {
        $rows = array_map(static fn (Fix $fix): array => [
            'vehicle_id' => $vehicle->id,
            'organization_id' => $vehicle->organization_id,
            'recorded_at' => $fix->at,
            'received_at' => $now,
            'location' => Point::ewkt($fix->point),
            'speed_kmh' => $fix->speed,
            'heading' => $fix->heading,
            'ignition' => $fix->ignition,
            'accuracy_m' => $fix->accuracy,
        ], $fixes);

        return $rows === [] ? 0 : DB::table('positions')->insertOrIgnore($rows);
    }

    /**
     * @param  non-empty-list<Fix>  $fresh
     * @return list<Alert>
     */
    private function watch(Vehicle $vehicle, VehicleState $state, array $fresh): array
    {
        $raised = $this->zones->follow($vehicle, $fresh);
        $limit = $vehicle->speedLimit();
        $speed = new SpeedWatch($state->fast_points, $state->speeding_since !== null);
        foreach ($fresh as $fix) {
            if ($speed->see($fix->speed, $limit)) {
                $raised[] = $this->alerts->raise(
                    $vehicle, AlertType::Speeding, "{$fix->speed} km/h, limite {$limit}", $fix->at,
                    (string) $fix->at->getTimestamp(), $fix->point, details: ['speed' => $fix->speed, 'limit' => $limit],
                );
            }
        }
        $state->fast_points = $speed->fastPoints;
        $state->speeding_since = $speed->speeding ? ($state->speeding_since ?? end($fresh)->at) : null;

        return array_values(array_filter($raised));
    }

    /** @param  non-empty-list<Fix>  $fresh */
    private function move(Vehicle $vehicle, VehicleState $state, array $fresh, CarbonImmutable $now): VehicleState
    {
        $before = $state->exists ? $state->location : null;
        foreach ($fresh as $fix) {
            $motion = match (true) {
                $fix->speed >= 5 => Motion::Moving,
                $fix->ignition === true => Motion::Idling,
                default => Motion::Stopped,
            };
            if ($state->motion !== $motion) {
                $state->motion = $motion;
                $state->motion_since = $fix->at;
            }
        }
        $last = $fresh[count($fresh) - 1];
        $state->fill([
            'location' => $last->point,
            'recorded_at' => $last->at,
            'received_at' => $now,
            'speed_kmh' => $last->speed,
            // Sans cap donné par le boîtier, celui du dernier déplacement net.
            'heading' => $last->heading ?? ($before !== null && Geo::meters($before, $last->point) > 15
                ? Geo::heading($before, $last->point)
                : $state->heading),
            'ignition' => $last->ignition,
            'silent_since' => null,
        ])->save();

        return $state;
    }

    /** @param  list<Alert>  $alerts */
    private function announce(Vehicle $vehicle, VehicleState $state, array $alerts): void
    {
        $vehicle->setRelation('state', $state);
        // Le temps réel est un confort : s'il est coupé, le boîtier ne doit pas renvoyer son lot.
        rescue(function () use ($vehicle, $alerts): void {
            VehicleMoved::dispatch($vehicle);
            foreach ($alerts as $alert) {
                AlertRaised::dispatch($alert);
            }
        });
        if ($state->place_location === null || Geo::meters($state->place_location, $state->location) > 150) {
            LocateVehicle::dispatch($vehicle->organization_id, $vehicle->id);
        }
    }
}
