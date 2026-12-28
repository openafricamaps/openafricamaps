@php use App\Support\Say; @endphp
<x-page title="Véhicules" :lead="$vehicles->total().' véhicule'.($vehicles->total() > 1 ? 's' : '').($archived ? ' en archive' : '')">
    <x-slot:actions>@can('manage-fleet')<flux:button variant="primary" icon="plus" wire:click="add">Ajouter un véhicule</flux:button>@endcan</x-slot:actions>
    <div class="mb-4 grid items-center gap-2 sm:flex sm:flex-wrap">
        <flux:input wire:model.live.debounce.300ms="search" icon="magnifying-glass" placeholder="Nom, plaque ou chauffeur" aria-label="Chercher" clearable class="sm:w-72!" />
        <flux:select wire:model.live="kind" aria-label="Type" class="sm:w-48!"><flux:select.option value="">Tous les types</flux:select.option>@foreach (\App\Enums\VehicleKind::cases() as $case)<flux:select.option value="{{ $case->value }}">{{ $case->label() }}</flux:select.option>@endforeach</flux:select>
        <flux:checkbox wire:model.live="archived" label="Archives" class="sm:ms-2" />
    </div>
    <flux:card wire:loading.class="opacity-60" wire:target="search, kind, archived, gotoPage, nextPage, previousPage">
        @if ($vehicles->isEmpty())
            <x-empty icon="truck" :title="$search || $kind || $archived ? 'Aucun véhicule ne correspond' : 'Votre flotte est vide'">Ajoutez un véhicule, puis donnez-lui un boîtier GPS : ses positions arrivent aussitôt.</x-empty>
        @else
            <flux:table bleed class="relative" :paginate="$vehicles->hasPages() ? $vehicles : null">
                <flux:table.columns>
                    <flux:table.column>Véhicule</flux:table.column>
                    <flux:table.column>État</flux:table.column>
                    <flux:table.column class="hidden md:table-cell">Chauffeur</flux:table.column>
                    <flux:table.column class="hidden lg:table-cell">Aujourd’hui</flux:table.column>
                    <flux:table.column class="hidden sm:table-cell">Dernière position</flux:table.column>
                    <flux:table.column><span class="sr-only">Actions</span></flux:table.column>
                </flux:table.columns>
                <flux:table.rows>
                    @foreach ($vehicles as $vehicle)
                        @php $day = $today[$vehicle->id] ?? null; @endphp
                        <flux:table.row :key="$vehicle->id">
                            <flux:table.cell>
                                <flux:link :href="route('vehicles.show', $vehicle)" wire:navigate variant="ghost" :accent="false">{{ $vehicle->name }}</flux:link> @if ($vehicle->is_demo)<x-demo />@endif
                                <flux:text>{{ $vehicle->plate }}, {{ $vehicle->kind->label() }}</flux:text>
                            </flux:table.cell>
                            <flux:table.cell><x-sign :presence="$presences[$vehicle->id]" /></flux:table.cell>
                            <flux:table.cell class="hidden md:table-cell">{{ $vehicle->assignment?->driver->name ?? '–' }}</flux:table.cell>
                            <flux:table.cell class="hidden lg:table-cell">
                                @if ($day)<flux:text variant="strong">{{ Say::distance($day['meters']) }}</flux:text><flux:text>{{ $day['trips'] }} trajet{{ $day['trips'] > 1 ? 's' : '' }}, {{ Say::hours($day['seconds']) }}</flux:text>@else<flux:text>Aucun trajet</flux:text>@endif
                            </flux:table.cell>
                            <flux:table.cell class="hidden sm:table-cell">
                                @if ($vehicle->state)<flux:text variant="strong" class="max-w-64 truncate">{{ $vehicle->state->place ?? 'Lieu sans nom' }}</flux:text><flux:text>{{ Say::ago($vehicle->state->recorded_at) }}</flux:text>@else<flux:text>{{ $vehicle->device ? 'Le boîtier n’a rien envoyé' : 'Pas de boîtier' }}</flux:text>@endif
                            </flux:table.cell>
                            <flux:table.cell align="end">@can('manage-fleet')<flux:button size="sm" variant="ghost" icon="pencil-square" inset="top bottom" wire:click="edit('{{ $vehicle->id }}')" aria-label="Modifier {{ $vehicle->name }}" />@endcan</flux:table.cell>
                        </flux:table.row>
                    @endforeach
                </flux:table.rows>
            </flux:table>
        @endif
    </flux:card>
    @can('manage-fleet')@include('livewire.partials.vehicle-form', ['title' => $form->id ? 'Modifier le véhicule' : 'Ajouter un véhicule'])@endcan
</x-page>
