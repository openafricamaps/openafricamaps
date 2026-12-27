<?php

declare(strict_types=1);

namespace App\Livewire;

use App\Enums\DocumentKind;
use App\Enums\Permission;
use App\Livewire\Concerns\KeepsFiles;
use App\Models\Document;
use App\Models\Vehicle;
use App\Support\Journal;
use App\Support\Say;
use Flux\Flux;
use Illuminate\Contracts\View\View;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Livewire\Attributes\Locked;
use Livewire\Attributes\Title;
use Livewire\Attributes\Url;
use Livewire\Component;
use Livewire\WithPagination;

#[Title('Échéances')]
final class Documents extends Component
{
    use KeepsFiles, WithPagination;

    #[Url(as: 'etat')]
    public string $status = '';

    #[Url(as: 'vehicule')]
    public string $vehicleId = '';

    #[Locked]
    public ?string $documentId = null;

    public string $vehicle_id = '';

    public string $kind = 'insurance';

    public string $number = '';

    public string $issued_on = '';

    public string $expires_on = '';

    public function updated(string $name): void
    {
        if (in_array($name, ['status', 'vehicleId'], true)) {
            $this->resetPage();
        }
    }

    public function open(?string $id = null): void
    {
        $this->authorize(Permission::ManageDocuments->value);
        $this->reset('documentId', 'vehicle_id', 'kind', 'number', 'issued_on', 'expires_on', 'files');
        $this->resetValidation();
        $this->vehicle_id = $this->vehicleId;
        if ($id !== null) {
            $document = Document::query()->findOrFail($id);
            $this->documentId = $document->id;
            $this->vehicle_id = $document->vehicle_id;
            $this->kind = $document->kind->value;
            $this->number = $document->number ?? '';
            $this->issued_on = $document->issued_on?->toDateString() ?? '';
            $this->expires_on = $document->expires_on?->toDateString() ?? '';
        }
        $this->modal('document')->show();
    }

    public function save(): void
    {
        $this->authorize(Permission::ManageDocuments->value);
        $input = $this->validate([
            'vehicle_id' => ['required', 'uuid', Rule::exists('vehicles', 'id')->where('organization_id', Auth::user()->organization_id)],
            'kind' => ['required', Rule::enum(DocumentKind::class)],
            'number' => ['nullable', 'string', 'max:60'],
            'issued_on' => ['nullable', 'date_format:Y-m-d'],
            'expires_on' => ['nullable', 'date_format:Y-m-d', ...($this->issued_on === '' ? [] : ['after:issued_on'])],
            ...$this->fileRules(),
        ], ['expires_on.after' => 'La fin de validité doit venir après le début.'], [
            'vehicle_id' => 'véhicule', 'number' => 'numéro', 'issued_on' => 'début', 'expires_on' => 'fin de validité', 'files.*' => 'fichier',
        ]);
        unset($input['files']);
        $document = $this->documentId === null ? new Document : Document::query()->findOrFail($this->documentId);
        $document->fill(array_map(static fn (?string $value): ?string => $value === '' ? null : $value, $input))->save();
        $this->keepFiles($document);
        Journal::write($this->documentId === null ? 'document.created' : 'document.updated', $document->kind->label().', '.$document->vehicle->name);
        $this->modal('document')->close();
        Flux::toast('Document enregistré.', variant: 'success');
    }

    public function delete(string $id): void
    {
        $this->authorize(Permission::ManageDocuments->value);
        $document = Document::query()->with(['attachments', 'vehicle'])->findOrFail($id);
        $paths = $document->attachments->pluck('path')->all();
        $document->attachments()->delete();
        $document->delete();
        Storage::delete($paths);
        Journal::write('document.deleted', $document->kind->label().', '.$document->vehicle->name);
        Flux::toast('Document supprimé.');
    }

    public function render(): View
    {
        $today = Say::now()->startOfDay();
        $base = Document::query()->whereHas('vehicle', fn ($query) => $query->active())
            ->when(Str::isUuid($this->vehicleId), fn ($query) => $query->where('vehicle_id', $this->vehicleId));
        $expired = fn ($query) => $query->where('expires_on', '<', $today->toDateString());
        $soon = fn ($query) => $query->whereBetween('expires_on', [$today->toDateString(), $today->addDays(30)->toDateString()]);

        return view('livewire.documents', [
            'today' => $today,
            'expired' => $expired($base->clone())->count(),
            'soon' => $soon($base->clone())->count(),
            'documents' => $base->with(['vehicle', 'attachments'])
                ->when($this->status === 'expired', $expired)->when($this->status === 'soon', $soon)
                ->orderByRaw('expires_on nulls last')->paginate(25),
            'vehicles' => Vehicle::query()->active()->orderBy('name')->get(),
        ]);
    }
}
