<?php

declare(strict_types=1);

namespace App\Livewire;

use App\Enums\AlertType;
use App\Enums\Permission;
use App\Models\Alert;
use App\Models\Vehicle;
use App\Support\Journal;
use Flux\Flux;
use Illuminate\Contracts\View\View;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Str;
use Livewire\Attributes\Title;
use Livewire\Attributes\Url;
use Livewire\Component;
use Livewire\WithPagination;

#[Title('Alertes')]
final class Alerts extends Component
{
    use WithPagination;

    #[Url(as: 'etat')]
    public string $status = 'open';

    #[Url(as: 'type')]
    public string $type = '';

    #[Url(as: 'vehicule')]
    public string $vehicleId = '';

    public function updated(): void
    {
        $this->resetPage();
    }

    public function acknowledge(string $id): void
    {
        $this->authorize(Permission::HandleAlerts->value);
        Alert::query()->findOrFail($id)->acknowledge(Auth::user());
        $this->count();
    }

    /** Traite ce que les filtres montrent, et rien d'autre. */
    public function acknowledgeAll(): void
    {
        $this->authorize(Permission::HandleAlerts->value);
        $done = $this->filtered()->whereNull('acknowledged_at')->update(['acknowledged_at' => now(), 'acknowledged_by' => Auth::id()]);
        Journal::write('alerts.acknowledged', "{$done} alertes");
        Flux::toast("{$done} alertes traitées.", variant: 'success');
        $this->count();
    }

    private function count(): void
    {
        $this->js('$store.open.alerts = '.Alert::query()->whereNull('acknowledged_at')->count());
    }

    /** @return Builder<Alert> */
    private function filtered(): Builder
    {
        return Alert::query()
            ->when($this->status === 'open', fn ($query) => $query->whereNull('acknowledged_at'))
            ->when($this->status === 'done', fn ($query) => $query->whereNotNull('acknowledged_at'))
            ->when(AlertType::tryFrom($this->type), fn ($query, $type) => $query->where('type', $type))
            ->when(Str::isUuid($this->vehicleId), fn ($query) => $query->where('vehicle_id', $this->vehicleId));
    }

    public function render(): View
    {
        return view('livewire.alerts', [
            'alerts' => $this->filtered()->with(['vehicle', 'zone', 'acknowledger'])->latest('occurred_at')->paginate(25),
            'vehicles' => Vehicle::query()->orderBy('name')->get(),
        ]);
    }
}
