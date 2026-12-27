<?php

declare(strict_types=1);

namespace App\Livewire;

use App\Enums\Permission;
use App\Fleet\Map\Places;
use App\Fleet\Map\VehicleCard;
use App\Fleet\Map\ZoneShape;
use App\Fleet\Trips\DayBand;
use App\Livewire\Concerns\AsksMaps;
use App\Models\Alert;
use App\Models\Vehicle;
use App\Support\Say;
use Illuminate\Contracts\View\View;
use Illuminate\Support\Facades\Auth;
use Livewire\Attributes\Renderless;
use Livewire\Attributes\Title;
use Livewire\Component;
use OpenAfricaMaps\Laravel\Coordinate;

/** Le poste de contrôle. Après l'ouverture, la page vit dans `live.js` et demande ici ce qui lui manque. */
#[Title('En direct')]
final class Live extends Component
{
    use AsksMaps;

    /** @return array<string, mixed> */
    #[Renderless]
    public function snapshot(): array
    {
        $vehicles = Vehicle::query()->active()->with(['state', 'assignment.driver'])->orderBy('name')->get();

        return [
            'vehicles' => $vehicles->map(VehicleCard::of(...))->all(),
            'bands' => (object) DayBand::of(Say::now()),
            'alerts' => Alert::query()->with('vehicle')->whereNull('acknowledged_at')->latest('occurred_at')->limit(50)->get()
                ->map(static fn (Alert $alert): array => $alert->card())->all(),
            'open' => Alert::query()->whereNull('acknowledged_at')->count(),
            'day' => DayBand::now(),
        ];
    }

    #[Renderless]
    public function acknowledge(string $id): void
    {
        $this->authorize(Permission::HandleAlerts->value);
        Alert::query()->findOrFail($id)->acknowledge(Auth::user());
    }

    /** @return list<array<string, mixed>>|null */
    #[Renderless]
    public function suggest(string $words, Places $places): ?array
    {
        return $this->ask(fn () => $places->suggest(mb_substr($words, 0, 80)));
    }

    /** @return list<array<string, mixed>>|null */
    #[Renderless]
    public function nearest(float $latitude, float $longitude, Places $places): ?array
    {
        return $this->ask(fn () => $places->nearestVehicles(new Coordinate($latitude, $longitude)));
    }

    public function render(): View
    {
        return view('livewire.live', [
            'center' => app(Places::class)->around(),
            'data' => [
                ...$this->snapshot(),
                'organization' => Auth::user()->organization_id,
                'silence' => Auth::user()->organization->silence_minutes,
                'zones' => array_map(static fn (array $zone): array => ['id' => $zone['id'], 'rings' => $zone['rings'], 'color' => $zone['tint']], ZoneShape::all()),
            ],
        ]);
    }
}
