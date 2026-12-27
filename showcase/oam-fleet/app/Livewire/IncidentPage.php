<?php

declare(strict_types=1);

namespace App\Livewire;

use App\Enums\IncidentStatus;
use App\Enums\Permission;
use App\Livewire\Concerns\KeepsFiles;
use App\Models\Incident;
use App\Support\Journal;
use Illuminate\Contracts\View\View;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Livewire\Component;

final class IncidentPage extends Component
{
    use KeepsFiles;

    public Incident $incident;

    public string $body = '';

    public function mount(Incident $incident): void
    {
        $this->incident = $incident;
    }

    public function note(): void
    {
        $this->authorize(Permission::ManageIncidents->value);
        $this->validate(['body' => ['required_without:files', 'nullable', 'string', 'max:4000'], ...$this->fileRules()], ['body.required_without' => 'Écrivez une note ou ajoutez un fichier.'], ['body' => 'note', 'files.*' => 'fichier']);
        $added = count($this->files);
        DB::transaction(function () use ($added): void {
            $this->keepFiles($this->incident);
            $this->write(trim($this->body.($added ? ($this->body === '' ? '' : "\n").($added === 1 ? '1 fichier ajouté.' : "{$added} fichiers ajoutés.") : '')));
        });
        $this->reset('body');
    }

    public function move(string $status): void
    {
        $this->authorize(Permission::ManageIncidents->value);
        $status = IncidentStatus::from($status);
        if ($status === $this->incident->status) {
            return;
        }
        DB::transaction(function () use ($status): void {
            $this->incident->update(['status' => $status, 'closed_at' => $status === IncidentStatus::Closed ? now() : null]);
            $this->write(null, $status);
        });
        Journal::write('incident.moved', "n° {$this->incident->number} : {$status->label()}");
    }

    private function write(?string $body, ?IncidentStatus $status = null): void
    {
        $this->incident->notes()->create([
            'organization_id' => $this->incident->organization_id,
            'user_id' => Auth::id(),
            'user_name' => Auth::user()->name,
            'status' => $status?->value,
            'body' => $body,
        ]);
    }

    public function render(): View
    {
        return view('livewire.incident-page', [
            'notes' => $this->incident->notes()->oldest('created_at')->get(),
            'attachments' => $this->incident->attachments()->oldest('created_at')->get(),
        ])->title("Incident n° {$this->incident->number}");
    }
}
