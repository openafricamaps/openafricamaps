<?php

declare(strict_types=1);

namespace App\Livewire;

use App\Enums\Permission;
use App\Models\Device;
use App\Models\Vehicle;
use App\Support\Journal;
use Illuminate\Contracts\View\View;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Livewire\Attributes\Locked;
use Livewire\Attributes\Title;
use Livewire\Component;

#[Title('Boîtiers GPS')]
final class Devices extends Component
{
    public string $vehicle_id = '';

    public string $name = '';

    /** Montré une fois, puis oublié : la base n'en garde que l'empreinte. */
    #[Locked]
    public ?string $token = null;

    #[Locked]
    public ?string $deviceId = null;

    public function boot(): void
    {
        $this->authorize(Permission::ManageFleet->value);
    }

    public function open(): void
    {
        $this->reset();
        $this->resetValidation();
        $this->modal('device')->show();
    }

    public function save(): void
    {
        $input = $this->validate([
            'vehicle_id' => ['required', 'uuid', Rule::exists('vehicles', 'id')->where('organization_id', Auth::user()->organization_id)],
            'name' => ['required', 'string', 'max:60'],
        ], attributes: ['vehicle_id' => 'véhicule', 'name' => 'nom']);
        DB::transaction(function () use ($input): void {
            // Un véhicule n'a qu'un boîtier : le nouveau remplace l'ancien, dont le jeton ne sert plus.
            Device::query()->where('vehicle_id', $input['vehicle_id'])->whereNull('revoked_at')->update(['revoked_at' => now()]);
            $device = new Device($input);
            $this->token = $device->renewToken();
            $device->save();
            $this->deviceId = $device->id;
        });
        Journal::write('device.created', $input['name']);
    }

    public function renew(string $id): void
    {
        $device = Device::query()->whereNull('revoked_at')->findOrFail($id);
        $this->reset();
        $this->token = $device->renewToken();
        $device->save();
        $this->deviceId = $device->id;
        Journal::write('device.renewed', $device->name);
        $this->modal('device')->show();
    }

    public function revoke(string $id): void
    {
        $device = Device::query()->findOrFail($id);
        $device->update(['revoked_at' => now()]);
        Journal::write('device.revoked', $device->name);
    }

    public function forget(): void
    {
        $this->reset();
        $this->modal('device')->close();
    }

    public function render(): View
    {
        return view('livewire.devices', [
            'devices' => Device::query()->with('vehicle')->whereNull('revoked_at')->get()->sortBy('vehicle.name'),
            // Le modèle ne le garde pas en mémoire : il sert à dire si le boîtier a déjà parlé.
            'heard' => $this->deviceId === null ? null : Device::query()->find($this->deviceId)?->last_seen_at,
            'vehicles' => Vehicle::query()->active()->with('device')->orderBy('name')->get(),
        ]);
    }
}
