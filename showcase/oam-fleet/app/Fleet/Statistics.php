<?php

declare(strict_types=1);

namespace App\Fleet;

use App\Models\Alert;
use App\Models\Trip;
use App\Models\Vehicle;
use App\Support\Say;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/** Ce que la flotte a fait sur les derniers jours, aujourd'hui compris. */
final readonly class Statistics
{
    public const PERIODS = [7, 30, 90];

    public int $days;

    public CarbonImmutable $from;

    public function __construct(int $days)
    {
        $this->days = in_array($days, self::PERIODS, true) ? $days : self::PERIODS[0];
        $this->from = Say::now()->startOfDay()->subDays($this->days - 1);
    }

    /** La distance posée sur les routes quand elle existe, sinon celle du GPS. */
    private const METERS = 'coalesce(sum(coalesce(matched_distance_m, raw_distance_m)), 0)';

    /** @return array{meters: int, trips: int, moving: int, paused: int, active: int, speeding: int} */
    public function totals(bool $before = false): array
    {
        $from = $before ? $this->from->subDays($this->days) : $this->from;
        $to = $from->addDays($this->days);
        $row = Trip::query()->where('started_at', '>=', $from)->where('started_at', '<', $to)->toBase()
            ->selectRaw(self::METERS.' as meters, count(*) as trips, coalesce(sum(moving_seconds), 0) as moving, coalesce(sum(paused_seconds), 0) as paused, count(distinct vehicle_id) as active')
            ->first();

        return [
            ...array_map(intval(...), (array) $row),
            'speeding' => Alert::query()->where('type', 'speeding')->where('occurred_at', '>=', $from)->where('occurred_at', '<', $to)->count(),
        ];
    }

    /** @return list<array{day: CarbonImmutable, meters: int}> Un jour sans trajet compte zéro. */
    public function daily(): array
    {
        $found = Trip::query()->where('started_at', '>=', $this->from)->toBase()
            ->selectRaw('(started_at at time zone ?)::date as day, '.self::METERS.' as meters', [Say::zone()])
            ->groupBy('day')->pluck('meters', 'day');

        return array_map(fn (int $index): array => [
            'day' => $day = $this->from->addDays($index),
            'meters' => (int) ($found[$day->toDateString()] ?? 0),
        ], range(0, $this->days - 1));
    }

    /** @return Collection<int, VehicleTotals> */
    public function vehicles(): Collection
    {
        $trips = Trip::query()->where('started_at', '>=', $this->from)->toBase()
            ->selectRaw('vehicle_id, '.self::METERS.' as meters, count(*) as trips, sum(moving_seconds) as moving, sum(paused_seconds) as paused, max(max_speed_kmh) as fastest, count(distinct (started_at at time zone ?)::date) as days', [Say::zone()])
            ->groupBy('vehicle_id')->get()->keyBy('vehicle_id');
        $speeding = DB::table('alerts')->where('type', 'speeding')->where('occurred_at', '>=', $this->from)
            ->whereIn('vehicle_id', $trips->keys())->selectRaw('vehicle_id, count(*) as total')->groupBy('vehicle_id')->pluck('total', 'vehicle_id');

        return Vehicle::query()->active()->with('assignment.driver')->orderBy('name')->get()
            ->map(function (Vehicle $vehicle) use ($trips, $speeding): VehicleTotals {
                $row = $trips[$vehicle->id] ?? null;

                return new VehicleTotals(
                    vehicle: $vehicle,
                    meters: (int) ($row->meters ?? 0),
                    trips: (int) ($row->trips ?? 0),
                    moving: (int) ($row->moving ?? 0),
                    paused: (int) ($row->paused ?? 0),
                    fastest: (int) ($row->fastest ?? 0),
                    days: (int) ($row->days ?? 0),
                    speeding: (int) ($speeding[$vehicle->id] ?? 0),
                );
            })->sortByDesc('meters')->values();
    }
}
