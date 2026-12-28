<?php

declare(strict_types=1);

namespace App\Livewire;

use App\Enums\Permission;
use App\Enums\VehicleKind;
use App\Fleet\Map\Presence;
use App\Fleet\Trips\DayTotals;
use App\Livewire\Forms\VehicleForm;
use App\Models\Vehicle;
use App\Support\Say;
use Flux\Flux;
use Illuminate\Contracts\View\View;
use Illuminate\Support\Facades\Auth;
use Livewire\Attributes\Title;
use Livewire\Attributes\Url;
use Livewire\Component;
use Livewire\WithPagination;

#[Title('Véhicules')]
final class Vehicles extends Component
{
    use WithPagination;

    public VehicleForm $form;

    #[Url(as: 'q')]
    public string $search = '';

    #[Url(as: 'type')]
    public string $kind = '';

    #[Url(as: 'archives')]
    public bool $archived = false;

    public function updated(string $name): void
    {
        if (! str_starts_with($name, 'form.')) {
            $this->resetPage();
        }
    }

    public function add(): void
    {
        $this->authorize(Permission::ManageFleet->value);
        $this->form->clear();
        $this->modal('vehicle')->show();
    }

    public function edit(string $id): void
    {
        $this->authorize(Permission::ManageFleet->value);
        $this->form->fillFrom(Vehicle::query()->findOrFail($id));
        $this->modal('vehicle')->show();
    }

    public function save(): void
    {
        $this->authorize(Permission::ManageFleet->value);
        $this->form->save();
        $this->modal('vehicle')->close();
        Flux::toast('Véhicule enregistré.', variant: 'success');
    }

    public function render(): View
    {
        $words = '%'.addcslashes(trim($this->search), '%_\\').'%';
        $vehicles = Vehicle::query()->with(['state', 'assignment.driver', 'device'])
            ->when($this->archived, fn ($query) => $query->whereNotNull('archived_at'), fn ($query) => $query->active())
            ->when(trim($this->search) !== '', fn ($query) => $query->where(fn ($query) => $query
                ->where('name', 'ilike', $words)->orWhere('plate', 'ilike', $words)
                ->orWhereHas('assignment.driver', fn ($query) => $query->where('name', 'ilike', $words))))
            ->when(VehicleKind::tryFrom($this->kind), fn ($query, $kind) => $query->where('kind', $kind))
            ->orderBy('name')->paginate(25);
        $silence = Auth::user()->organization->silence_minutes;

        return view('livewire.vehicles', [
            'vehicles' => $vehicles,
            'presences' => $vehicles->getCollection()->mapWithKeys(fn (Vehicle $vehicle): array => [$vehicle->id => Presence::of($vehicle->state, $silence)]),
            'today' => DayTotals::of(Say::now(), $vehicles->getCollection()->modelKeys()),
        ]);
    }
}
