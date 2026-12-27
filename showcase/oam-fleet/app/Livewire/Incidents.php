<?php

declare(strict_types=1);

namespace App\Livewire;

use App\Enums\IncidentKind;
use App\Enums\IncidentSeverity;
use App\Enums\IncidentStatus;
use App\Enums\Permission;
use App\Fleet\Map\Atlas;
use App\Livewire\Concerns\KeepsFiles;
use App\Models\Assignment;
use App\Models\Incident;
use App\Models\Organization;
use App\Models\Vehicle;
use App\Support\Journal;
use App\Support\Say;
use Carbon\CarbonImmutable;
use Illuminate\Contracts\View\View;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Livewire\Attributes\Title;
use Livewire\Attributes\Url;
use Livewire\Component;
use Livewire\WithPagination;

#[Title('Incidents')]
final class Incidents extends Component
{
    use KeepsFiles, WithPagination;

    #[Url(as: 'etat')]
    public string $status = 'current';

    public string $vehicle_id = '';

    public string $kind = 'breakdown';

    public string $severity = 'medium';

    public string $title = '';

    public string $description = '';

    public string $occurred_at = '';

    public bool $here = true;

    public function updatedStatus(): void
    {
        $this->resetPage();
    }

    public function open(string $vehicle = ''): void
    {
        $this->authorize(Permission::ManageIncidents->value);
        $this->reset('vehicle_id', 'kind', 'severity', 'title', 'description', 'here', 'files');
        $this->resetValidation();
        $this->vehicle_id = $vehicle;
        $this->occurred_at = Say::now()->format('Y-m-d\TH:i');
        $this->modal('incident')->show();
    }

    public function mount(): void
    {
        if (request()->query('nouveau') !== null && Auth::user()->can(Permission::ManageIncidents->value)) {
            $this->open((string) request()->query('nouveau'));
        }
    }

    public function save(Atlas $atlas): mixed
    {
        $this->authorize(Permission::ManageIncidents->value);
        $input = $this->validate([
            'vehicle_id' => ['required', 'uuid', Rule::exists('vehicles', 'id')->where('organization_id', Auth::user()->organization_id)],
            'kind' => ['required', Rule::enum(IncidentKind::class)],
            'severity' => ['required', Rule::enum(IncidentSeverity::class)],
            'title' => ['required', 'string', 'max:120'],
            'description' => ['nullable', 'string', 'max:4000'],
            'occurred_at' => ['required', 'date_format:Y-m-d\TH:i'],
            ...$this->fileRules(),
        ], attributes: ['vehicle_id' => 'véhicule', 'title' => 'titre', 'description' => 'description', 'occurred_at' => 'date', 'files.*' => 'fichier']);
        unset($input['files']);
        $at = CarbonImmutable::createFromFormat('Y-m-d\TH:i', $input['occurred_at'], Say::zone());
        if ($at > now()->addMinutes(5)) {
            $this->addError('occurred_at', 'Cette date est dans l’avenir.');

            return null;
        }
        $vehicle = Vehicle::query()->with('state')->findOrFail($input['vehicle_id']);
        $point = $this->here ? $vehicle->state?->location : null;
        $incident = DB::transaction(function () use ($input, $at, $vehicle, $point): Incident {
            // Les numéros se suivent dans une organisation : on la garde pour soi le temps d'en prendre un.
            Organization::query()->whereKey($vehicle->organization_id)->lockForUpdate()->value('id');
            $incident = Incident::query()->create([
                ...$input,
                'description' => $input['description'] ?: null,
                'number' => 1 + (int) Incident::query()->max('number'),
                'occurred_at' => $at,
                'location' => $point,
                'reported_by' => Auth::id(),
                'driver_id' => Assignment::query()->where('vehicle_id', $vehicle->id)->where('started_at', '<=', $at)
                    ->where(fn ($query) => $query->whereNull('ended_at')->orWhere('ended_at', '>', $at))->value('driver_id'),
            ]);
            $this->keepFiles($incident);

            return $incident;
        });
        // Après l'enregistrement : le nom du lieu dépend du réseau, l'incident non.
        if ($point !== null) {
            $incident->update(['place' => $atlas->describe($point)]);
        }
        Journal::write('incident.created', "n° {$incident->number} {$incident->title}");

        return $this->redirectRoute('incidents.show', $incident, navigate: true);
    }

    public function render(): View
    {
        return view('livewire.incidents', [
            'incidents' => Incident::query()->with(['vehicle', 'driver'])->withCount('attachments')
                ->when($this->status === 'current', fn ($query) => $query->where('status', '!=', IncidentStatus::Closed))
                ->when($this->status === 'closed', fn ($query) => $query->where('status', IncidentStatus::Closed))
                ->latest('occurred_at')->paginate(20),
            'vehicles' => Vehicle::query()->active()->orderBy('name')->get(),
        ]);
    }
}
