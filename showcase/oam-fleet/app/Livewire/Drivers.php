<?php

declare(strict_types=1);

namespace App\Livewire;

use App\Enums\Permission;
use App\Models\Assignment;
use App\Models\Driver;
use App\Support\Journal;
use Carbon\CarbonImmutable;
use Flux\Flux;
use Illuminate\Contracts\View\View;
use Illuminate\Support\Facades\DB;
use Livewire\Attributes\Locked;
use Livewire\Attributes\Title;
use Livewire\Attributes\Url;
use Livewire\Component;
use Livewire\WithPagination;

#[Title('Chauffeurs')]
final class Drivers extends Component
{
    use WithPagination;

    #[Url(as: 'q')]
    public string $search = '';

    #[Url(as: 'archives')]
    public bool $archived = false;

    #[Locked]
    public ?string $driverId = null;

    public string $name = '';

    public string $phone = '';

    public string $licence_number = '';

    public string $licence_expires_on = '';

    public function updated(string $name): void
    {
        if (in_array($name, ['search', 'archived'], true)) {
            $this->resetPage();
        }
    }

    public function open(?string $id = null): void
    {
        $this->authorize(Permission::ManageFleet->value);
        $this->reset('driverId', 'name', 'phone', 'licence_number', 'licence_expires_on');
        $this->resetValidation();
        if ($id !== null) {
            $driver = Driver::query()->findOrFail($id);
            $this->driverId = $driver->id;
            $this->name = $driver->name;
            $this->phone = $driver->phone ?? '';
            $this->licence_number = $driver->licence_number ?? '';
            $this->licence_expires_on = $driver->licence_expires_on?->toDateString() ?? '';
        }
        $this->modal('driver')->show();
    }

    public function save(): void
    {
        $this->authorize(Permission::ManageFleet->value);
        $input = $this->validate([
            'name' => ['required', 'string', 'min:2', 'max:80'],
            'phone' => ['nullable', 'string', 'max:20', 'regex:/^\+?[0-9 ]{8,}$/'],
            'licence_number' => ['nullable', 'string', 'max:40'],
            'licence_expires_on' => ['nullable', 'date_format:Y-m-d'],
        ], ['phone.regex' => 'Écrivez un numéro, par exemple +223 70 00 00 00.'], [
            'name' => 'nom', 'phone' => 'téléphone', 'licence_number' => 'numéro de permis', 'licence_expires_on' => 'fin de validité',
        ]);
        $driver = $this->driverId === null ? new Driver : Driver::query()->findOrFail($this->driverId);
        $driver->fill(array_map(static fn (?string $value): ?string => $value === '' ? null : $value, $input))->save();
        Journal::write($this->driverId === null ? 'driver.created' : 'driver.updated', $driver->name);
        $this->modal('driver')->close();
        Flux::toast('Chauffeur enregistré.', variant: 'success');
    }

    public function archive(string $id): void
    {
        $this->authorize(Permission::ManageFleet->value);
        $driver = Driver::query()->findOrFail($id);
        DB::transaction(function () use ($driver): void {
            Assignment::query()->where('driver_id', $driver->id)->whereNull('ended_at')->update(['ended_at' => now()]);
            $driver->update(['archived_at' => $driver->archived_at === null ? now() : null]);
        });
        Journal::write($driver->archived_at === null ? 'driver.restored' : 'driver.archived', $driver->name);
        Flux::toast($driver->archived_at === null ? 'Chauffeur remis dans la liste.' : 'Chauffeur archivé.');
    }

    public function render(): View
    {
        $words = '%'.addcslashes(trim($this->search), '%_\\').'%';

        return view('livewire.drivers', [
            'drivers' => Driver::query()->with('assignment.vehicle')
                ->when($this->archived, fn ($query) => $query->whereNotNull('archived_at'), fn ($query) => $query->active())
                ->when(trim($this->search) !== '', fn ($query) => $query->where(fn ($query) => $query->where('name', 'ilike', $words)->orWhere('phone', 'ilike', $words)))
                ->orderBy('name')->paginate(25),
            'soon' => CarbonImmutable::now()->addDays(30),
        ]);
    }
}
