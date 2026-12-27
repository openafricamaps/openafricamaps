<x-page title="Échéances" lead="Assurances, visites techniques, vignettes et cartes grises.">
    <x-slot:actions>@can('manage-documents')<flux:button variant="primary" icon="plus" wire:click="open">Ajouter un document</flux:button>@endcan</x-slot:actions>
    <div class="mb-3 grid gap-2 sm:flex sm:flex-wrap">
        <div class="flex flex-wrap gap-1.5" role="group" aria-label="Filtrer par échéance">@foreach (['' => 'Tous', 'expired' => "Expirés ({$expired})", 'soon' => "Sous 30 jours ({$soon})"] as $key => $label)<button type="button" wire:click="$set('status', '{{ $key }}')" aria-pressed="{{ $status === $key ? 'true' : 'false' }}" @class(['min-h-10 rounded-md border px-3 text-sm', 'border-petrol bg-petrol-soft font-medium' => $status === $key, 'border-line-strong bg-surface' => $status !== $key])>{{ $label }}</button>@endforeach</div>
        <flux:select wire:model.live="vehicleId" aria-label="Véhicule" class="sm:w-60!"><flux:select.option value="">Toute la flotte</flux:select.option>@foreach ($vehicles as $vehicle)<flux:select.option value="{{ $vehicle->id }}">{{ $vehicle->name }}</flux:select.option>@endforeach</flux:select>
    </div>
    <div class="sheet overflow-x-auto">
        @if ($documents->isEmpty())<x-empty title="Aucun document ici">L’équipe est prévenue trente jours, sept jours et le jour même avant chaque échéance.</x-empty>
        @else
            <table class="grid-table">
                <thead><tr><th>Document</th><th>Véhicule</th><th>Échéance</th><th class="hidden md:table-cell">Fichiers</th><th><span class="sr-only">Actions</span></th></tr></thead>
                <tbody>@foreach ($documents as $document)
                    <tr wire:key="{{ $document->id }}">
                        <td><span class="font-medium">{{ $document->kind->label() }}</span> @if ($document->is_demo)<x-demo />@endif @if ($document->number)<span class="reading block text-soft">{{ $document->number }}</span>@endif</td>
                        <td><a href="{{ route('vehicles.show', $document->vehicle) }}" wire:navigate class="underline-offset-4 hover:underline">{{ $document->vehicle->name }}</a></td>
                        <td><x-expiry :document="$document" /></td>
                        <td class="hidden md:table-cell">@forelse ($document->attachments as $file)<a href="{{ route('attachment', $file) }}" target="_blank" rel="noopener" class="block max-w-48 truncate text-petrol underline underline-offset-4">{{ $file->name }}</a>@empty<span class="text-soft">–</span>@endforelse</td>
                        <td class="text-end">@can('manage-documents')<flux:dropdown align="end"><flux:button size="sm" variant="ghost" icon="ellipsis-horizontal" aria-label="Actions sur {{ $document->kind->label() }}, {{ $document->vehicle->name }}" /><flux:menu><flux:menu.item icon="pencil" wire:click="open('{{ $document->id }}')">Modifier ou renouveler</flux:menu.item><flux:menu.item icon="trash" variant="danger" wire:click="delete('{{ $document->id }}')" wire:confirm="Supprimer ce document et ses fichiers ?">Supprimer</flux:menu.item></flux:menu></flux:dropdown>@endcan</td>
                    </tr>@endforeach
                </tbody>
            </table>
        @endif
    </div>
    @if ($documents->hasPages())<flux:pagination :paginator="$documents" class="mt-4" />@endif
    @can('manage-documents')
        <flux:modal name="document" class="w-full md:w-[30rem]"><form wire:submit="save" class="space-y-5">
            <flux:heading size="lg">{{ $documentId ? 'Modifier le document' : 'Ajouter un document' }}</flux:heading>
            <div class="grid gap-5 sm:grid-cols-2">
                <flux:select wire:model="vehicle_id" label="Véhicule"><flux:select.option value="">Choisir…</flux:select.option>@foreach ($vehicles as $vehicle)<flux:select.option value="{{ $vehicle->id }}">{{ $vehicle->name }}</flux:select.option>@endforeach</flux:select>
                <flux:select wire:model="kind" label="Document">@foreach (\App\Enums\DocumentKind::cases() as $case)<flux:select.option value="{{ $case->value }}">{{ $case->label() }}</flux:select.option>@endforeach</flux:select>
                <flux:input wire:model="issued_on" type="date" label="Début" badge="Facultatif" /><flux:input wire:model="expires_on" type="date" label="Fin de validité" badge="Facultatif" />
            </div>
            <flux:input wire:model="number" label="Numéro" badge="Facultatif" />
            <x-files :files="$files" label="Copie du document" />
            <div class="flex justify-end gap-2"><flux:modal.close><flux:button variant="ghost">Annuler</flux:button></flux:modal.close><flux:button type="submit" variant="primary">Enregistrer</flux:button></div>
        </form></flux:modal>
    @endcan
</x-page>
