<?php

declare(strict_types=1);

namespace App\Livewire\Concerns;

use App\Models\Document;
use App\Models\Incident;
use Illuminate\Http\UploadedFile;
use Livewire\WithFileUploads;

/** Des fichiers joints : des photos et des PDF, gardés hors du site public. */
trait KeepsFiles
{
    use WithFileUploads;

    /** @var array<int, UploadedFile> */
    public array $files = [];

    /** @return array<string, list<string>> */
    protected function fileRules(): array
    {
        return [
            'files' => ['array', 'max:5'],
            // Le type est lu dans le fichier, pas dans son nom.
            'files.*' => ['file', 'max:8192', 'mimes:pdf,jpg,jpeg,png,webp'],
        ];
    }

    /** Un nouvel envoi efface le reproche fait au précédent. */
    public function updatedFiles(): void
    {
        $this->resetErrorBag(['files', 'files.*']);
    }

    protected function keepFiles(Document|Incident $owner): void
    {
        foreach ($this->files as $file) {
            $owner->attachments()->create([
                'organization_id' => $owner->organization_id,
                'name' => mb_strimwidth($file->getClientOriginalName(), 0, 160),
                'path' => $file->store("organizations/{$owner->organization_id}"),
                'mime' => (string) $file->getMimeType(),
                'size' => $file->getSize(),
            ]);
        }
        $this->files = [];
    }
}
