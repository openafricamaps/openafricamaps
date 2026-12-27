<?php

declare(strict_types=1);

namespace App\Livewire;

use App\Fleet\Fix;
use App\Fleet\Map\Places;
use App\Fleet\Trips\Track;
use App\Models\Alert;
use App\Models\Trip;
use App\Models\Vehicle;
use App\Support\Say;
use Carbon\CarbonImmutable;
use Illuminate\Contracts\View\View;
use Illuminate\Support\Collection;
use Illuminate\Support\Str;
use Livewire\Attributes\Title;
use Livewire\Attributes\Url;
use Livewire\Component;

#[Title('Historique')]
final class History extends Component
{
    #[Url(as: 'vehicule', history: true)]
    public string $vehicleId = '';

    #[Url(as: 'jour', history: true)]
    public string $date = '';

    /** Seule la première page porte les positions. Ensuite, `day-loaded` les apporte. */
    private bool $isFirst = false;

    public function mount(): void
    {
        $this->isFirst = true;
        if (! Str::isUuid($this->vehicleId) || Vehicle::query()->whereKey($this->vehicleId)->doesntExist()) {
            // Le véhicule qui a roulé en dernier : une page vide n'apprend rien.
            $this->vehicleId = Trip::query()->latest('started_at')->value('vehicle_id')
                ?? Vehicle::query()->active()->orderBy('name')->value('id') ?? '';
        }
        if ($this->date === '') {
            $this->date = $this->lastDay()?->toDateString() ?? '';
        }
        $this->date = $this->day()->toDateString();
    }

    private function lastDay(): ?CarbonImmutable
    {
        return Trip::query()->where('vehicle_id', $this->vehicle()?->id)->latest('started_at')->first()?->started_at->setTimezone(Say::zone());
    }

    public function updated(string $name): void
    {
        if (in_array($name, ['vehicleId', 'date'], true)) {
            if ($name === 'vehicleId' && $this->trips()->isEmpty()) {
                $this->date = $this->lastDay()?->toDateString() ?? $this->date;
            }
            $this->date = $this->day()->toDateString();
            $this->dispatch('day-loaded', day: $this->load());
        }
    }

    public function move(int $days): void
    {
        $this->date = $this->day()->addDays(max(-1, min(1, $days)))->toDateString();
        $this->updated('date');
    }

    /** Le jour demandé, jamais dans l'avenir. Une date illisible donne aujourd'hui. */
    private function day(): CarbonImmutable
    {
        $today = Say::now()->startOfDay();
        $asked = preg_match('/^\d{4}-\d{2}-\d{2}$/', $this->date)
            ? rescue(fn () => CarbonImmutable::createFromFormat('!Y-m-d', $this->date, Say::zone()), $today, false)
            : $today;

        return $asked > $today ? $today : $asked;
    }

    private function vehicle(): ?Vehicle
    {
        return Str::isUuid($this->vehicleId) ? Vehicle::query()->with('organization')->find($this->vehicleId) : null;
    }

    /** @return Collection<int, Trip> */
    private function trips(): Collection
    {
        $day = $this->day();

        return Trip::query()->with('driver')->where('vehicle_id', $this->vehicle()?->id)
            ->where('started_at', '>=', $day)->where('started_at', '<', $day->addDay())
            ->orderBy('started_at')->get();
    }

    /** @return array<string, mixed> Ce que `history.js` dessine et rejoue. */
    private function load(): array
    {
        $day = $this->day();
        $midnight = $day->getTimestamp();
        $vehicle = $this->vehicle();
        // La requête ne passe pas par Eloquent : le véhicule, lui, est déjà celui de l'organisation.
        $track = $vehicle === null ? [] : app(Track::class)->between($vehicle->id, $day, $day->addDay());

        return [
            'midnight' => $midnight * 1000,
            'limit' => $vehicle?->speedLimit() ?? 80,
            'track' => array_map(static fn (Fix $fix): array => [
                $fix->at->getTimestamp() - $midnight, round($fix->point->longitude, 6), round($fix->point->latitude, 6), $fix->speed,
            ], $track),
            'trips' => $this->trips()->map(static fn (Trip $trip): array => [
                'id' => $trip->id,
                'from' => $trip->started_at->getTimestamp() - $midnight,
                'to' => min(86_400, $trip->ended_at->getTimestamp() - $midnight),
                'open' => $trip->is_open,
                'start' => $trip->start_location->toArray(),
                'stop' => $trip->end_location->toArray(),
                'lines' => $trip->matching === 'done' ? $trip->matched_lines : null,
            ])->all(),
        ];
    }

    public function render(): View
    {
        $day = $this->day();

        return view('livewire.history', [
            'day' => $day,
            'vehicle' => $this->vehicle(),
            'vehicles' => Vehicle::query()->orderBy('name')->get(),
            'trips' => $this->trips(),
            'alerts' => Alert::query()->where('vehicle_id', $this->vehicle()?->id)->where('occurred_at', '>=', $day)->where('occurred_at', '<', $day->addDay())->orderBy('occurred_at')->get(),
            'center' => app(Places::class)->around(),
            'data' => $this->isFirst ? $this->load() : null,
        ]);
    }
}
