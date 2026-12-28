<x-page title="Échéances" lead="Assurances, visites techniques, vignettes et cartes grises.">
    <x-slot:actions>@can('manage-documents')<flux:button variant="primary" icon="plus" wire:click="open">Ajouter un document</flux:button>@endcan</x-slot:actions>
    <div class="mb-4 grid gap-2 sm:flex sm:flex-wrap">
        <flux:select wire:model.live="status" aria-label="Échéance" class="sm:w-52!"><flux:select.option value="">Tous les documents</flux:select.option><flux:select.option value="expired">Expirés ({{ $expired }})</flux:select.option><flux:select.option value="soon">Sous 30 jours ({{ $soon }})</flux:select.option></flux:select>
        <flux:select wire:model.live="vehicleId" aria-label="Véhicule" class="sm:w-60!"><flux:select.option value="">Toute la flotte</flux:select.option>@foreach ($vehicles as $vehicle)<flux:select.option value="{{ $vehicle->id }}">{{ $vehicle->name }}</flux:select.option>@endforeach</flux:select>
    </div>
    <flux:card>
        @if ($documents->isEmpty())
            <x-empty icon="document-text" title="Aucun document ici">L’équipe est prévenue trente jours, sept jours et le jour même avant chaque échéance.</x-empty>
        @else
            <flux:table bleed class="relative" :paginate="$documents->hasPages() ? $documents : null">
                <flux:table.columns>
                    <flux:table.column>Document</flux:table.column>
                    <flux:table.column class="hidden sm:table-cell">Véhicule</flux:table.column>
                    <flux:table.column>Échéance</flux:table.column>
                    <flux:table.column class="hidden md:table-cell">Fichiers</flux:table.column>
                    <flux:table.column><span class="sr-only">Actions</span></flux:table.column>
                </flux:table.columns>
                <flux:table.rows>
                    @foreach ($documents as $document)
                        <flux:table.row :key="$document->id">
                            <flux:table.cell variant="strong">{{ $document->kind->label() }} @if ($document->is_demo)<x-demo />@endif @if ($document->number)<flux:text>{{ $document->number }}</flux:text>@endif<flux:text class="sm:hidden">{{ $document->vehicle->name }}</flux:text></flux:table.cell>
                            <flux:table.cell class="hidden sm:table-cell"><flux:link :href="route('vehicles.show', $document->vehicle)" wire:navigate variant="subtle">{{ $document->vehicle->name }}</flux:link></flux:table.cell>
                            <flux:table.cell><x-expiry :document="$document" /></flux:table.cell>
                            <flux:table.cell class="hidden md:table-cell">@forelse ($document->attachments as $file)<flux:link :href="route('attachment', $file)" external rel="noopener" class="block max-w-48 truncate">{{ $file->name }}</flux:link>@empty – @endforelse</flux:table.cell>
                            <flux:table.cell align="end">
                                @can('manage-documents')
                                    <flux:dropdown align="end">
                                        <flux:button size="sm" variant="ghost" icon="ellipsis-horizontal" inset="top bottom" aria-label="Actions sur {{ $document->kind->label() }}, {{ $document->vehicle->name }}" />
                                        <flux:menu>
                                            <flux:menu.item icon="pencil" wire:click="open('{{ $document->id }}')">Modifier ou renouveler</flux:menu.item>
                                            <flux:menu.item icon="trash" variant="danger" wire:click="delete('{{ $document->id }}')" wire:confirm="Supprimer ce document et ses fichiers ?">Supprimer</flux:menu.item>
                                        </flux:menu>
                                    </flux:dropdown>
                                @endcan
                            </flux:table.cell>
                        </flux:table.row>
                    @endforeach
                </flux:table.rows>
            </flux:table>
        @endif
    </flux:card>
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
