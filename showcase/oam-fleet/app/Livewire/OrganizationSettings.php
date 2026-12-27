<?php

declare(strict_types=1);

namespace App\Livewire;

use App\Enums\Permission;
use App\Support\Journal;
use App\Support\TimeZones;
use Flux\Flux;
use Illuminate\Contracts\View\View;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\Rule;
use Livewire\Attributes\Title;
use Livewire\Component;

#[Title('Réglages')]
final class OrganizationSettings extends Component
{
    public string $name = '';

    public string $timezone = '';

    public int $speed_limit_kmh = 80;

    public int $silence_minutes = 15;

    public int $retention_days = 180;

    public function mount(): void
    {
        $this->fill(Auth::user()->organization->only(['name', 'timezone', 'speed_limit_kmh', 'silence_minutes', 'retention_days']));
    }

    public function save(): void
    {
        $this->authorize(Permission::ManageOrganization->value);
        $input = $this->validate([
            'name' => ['required', 'string', 'min:2', 'max:80'],
            'timezone' => ['required', Rule::in(array_keys(TimeZones::all()))],
            'speed_limit_kmh' => ['required', 'integer', 'between:20,160'],
            'silence_minutes' => ['required', 'integer', 'between:5,240'],
            'retention_days' => ['required', 'integer', 'between:30,730'],
        ], attributes: ['name' => 'nom', 'timezone' => 'fuseau horaire', 'speed_limit_kmh' => 'limite de vitesse', 'silence_minutes' => 'délai', 'retention_days' => 'durée']);
        $organization = Auth::user()->organization;
        $organization->fill($input);
        $changed = array_keys($organization->getDirty());
        $organization->save();
        Journal::write('organization.updated', $organization->name, ['réglages' => $changed]);
        Flux::toast('Réglages enregistrés.', variant: 'success');
    }

    public function render(): View
    {
        return view('livewire.organization-settings', ['zones' => TimeZones::all()]);
    }
}
