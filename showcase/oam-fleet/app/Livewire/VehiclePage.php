<?php

declare(strict_types=1);

namespace App\Livewire;

use App\Enums\Permission;
use App\Fleet\AssignDriver;
use App\Fleet\Map\Presence;
use App\Fleet\Trips\DayBand;
use App\Livewire\Forms\VehicleForm;
use App\Models\Alert;
use App\Models\Driver;
use App\Models\Incident;
use App\Models\Vehicle;
use App\Support\Journal;
use App\Support\Say;
use Flux\Flux;
use Illuminate\Contracts\View\View;
use Illuminate\Support\Str;
use Livewire\Component;

final class VehiclePage extends Component
{
    public Vehicle $vehicle;

    public VehicleForm $form;

    public string $driverId = '';

    public function mount(Vehicle $vehicle): void
    {
        $this->vehicle = $vehicle;
        $this->driverId = $vehicle->assignment->driver_id ?? '';
    }

    public function assign(AssignDriver $assign): void
    {
        $this->authorize(Permission::AssignDrivers->value);
        $driver = Str::isUuid($this->driverId) ? Driver::query()->active()->findOrFail($this->driverId) : null;
        $assign($this->vehicle, $driver);
        $this->vehicle->unsetRelation('assignment');
        Flux::toast($driver === null ? 'Plus aucun chauffeur sur ce véhicule.' : "{$driver->name} conduit ce véhicule.", variant: 'success');
    }

    public function edit(): void
    {
        $this->authorize(Permission::ManageFleet->value);
        $this->form->fillFrom($this->vehicle);
        $this->modal('vehicle')->show();
    }

    public function save(): void
    {
        $this->authorize(Permission::ManageFleet->value);
        $this->form->id = $this->vehicle->id;
        $this->vehicle = $this->form->save();
        $this->modal('vehicle')->close();
        Flux::toast('Véhicule enregistré.', variant: 'success');
    }

    /** Un véhicule vendu garde son historique : il sort des listes, il n'est pas effacé. */
    public function archive(AssignDriver $assign): void
    {
        $this->authorize(Permission::ManageFleet->value);
        if ($this->vehicle->archived_at === null) {
            $assign($this->vehicle, null);
        }
        $this->vehicle->update(['archived_at' => $this->vehicle->archived_at === null ? now() : null]);
        Journal::write($this->vehicle->archived_at === null ? 'vehicle.restored' : 'vehicle.archived', $this->vehicle->name);
        $this->modal('archive')->close();
        $this->driverId = '';
    }

    public function render(): View
    {
        $today = Say::now()->startOfDay();
        $this->vehicle->loadMissing(['organization', 'state', 'device', 'assignment.driver']);
        $trips = $this->vehicle->trips()->with('driver')->where('started_at', '>=', $today->subDays(13))->latest('started_at')->get();
        $days = [];
        foreach (range(0, 13) as $ago) {
            $day = $today->subDays($ago);
            $of = $trips->filter(fn ($trip): bool => $trip->started_at >= $day && $trip->started_at < $day->addDay());
            $days[] = ['day' => $day, 'band' => DayBand::of($day, [$this->vehicle->id])[$this->vehicle->id] ?? [], 'meters' => $of->sum(fn ($trip): int => $trip->distance())];
        }

        return view('livewire.vehicle-page', [
            'presence' => Presence::of($this->vehicle->state, $this->vehicle->organization->silence_minutes),
            'days' => $days,
            'trips' => $trips->take(8),
            'documents' => $this->vehicle->documents()->withCount('attachments')->orderByRaw('expires_on nulls last')->get(),
            'incidents' => Incident::query()->where('vehicle_id', $this->vehicle->id)->latest('occurred_at')->limit(5)->get(),
            'alerts' => Alert::query()->where('vehicle_id', $this->vehicle->id)->latest('occurred_at')->limit(5)->get(),
            'drivers' => Driver::query()->active()->with('assignment.vehicle')->orderBy('name')->get(),
        ])->title($this->vehicle->name);
    }
}
