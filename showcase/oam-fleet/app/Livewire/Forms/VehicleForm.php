<?php

declare(strict_types=1);

namespace App\Livewire\Forms;

use App\Enums\VehicleKind;
use App\Models\Vehicle;
use App\Support\Journal;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Livewire\Form;

final class VehicleForm extends Form
{
    public ?string $id = null;

    public string $name = '';

    public string $plate = '';

    public string $kind = 'truck';

    public string $model = '';

    public ?int $year = null;

    public ?int $speed_limit_kmh = null;

    public function clear(): void
    {
        $this->reset();
        $this->resetValidation();
    }

    public function fillFrom(Vehicle $vehicle): void
    {
        $this->clear();
        $this->fill([...$vehicle->only(['id', 'name', 'plate', 'year', 'speed_limit_kmh']), 'kind' => $vehicle->kind->value, 'model' => $vehicle->model ?? '']);
    }

    public function save(): Vehicle
    {
        $this->plate = Str::upper(Str::squish($this->plate));
        $input = $this->validate([
            'name' => ['required', 'string', 'max:60'],
            'plate' => ['required', 'string', 'max:20', Rule::unique('vehicles')->where('organization_id', Auth::user()->organization_id)->ignore($this->id)],
            'kind' => ['required', Rule::enum(VehicleKind::class)],
            'model' => ['nullable', 'string', 'max:60'],
            'year' => ['nullable', 'integer', 'between:1970,'.(now()->year + 1)],
            'speed_limit_kmh' => ['nullable', 'integer', 'between:20,160'],
        ], ['plate.unique' => 'Un autre véhicule a déjà cette plaque.'], [
            'name' => 'nom', 'plate' => 'plaque', 'kind' => 'type', 'model' => 'modèle', 'year' => 'année', 'speed_limit_kmh' => 'limite de vitesse',
        ]);
        $input['model'] = $input['model'] ?: null;
        $vehicle = $this->id === null ? new Vehicle : Vehicle::query()->findOrFail($this->id);
        $vehicle->fill($input)->save();
        Journal::write($this->id === null ? 'vehicle.created' : 'vehicle.updated', "{$vehicle->name} ({$vehicle->plate})");

        return $vehicle;
    }
}
