@php use App\Support\Say; $dayNow = \App\Fleet\Trips\DayBand::now(); @endphp
<x-page title="Véhicules" :lead="$vehicles->total().' véhicule'.($vehicles->total() > 1 ? 's' : '').($archived ? ' en archive' : '')">
    <x-slot:actions>@can('manage-fleet')<flux:button variant="primary" icon="plus" wire:click="add">Ajouter un véhicule</flux:button>@endcan</x-slot:actions>
    <div class="mb-3 grid items-center gap-2 sm:flex sm:flex-wrap">
        <flux:input wire:model.live.debounce.300ms="search" icon="magnifying-glass" placeholder="Nom, plaque ou chauffeur" aria-label="Chercher" clearable class="sm:w-72!" />
        <flux:select wire:model.live="kind" aria-label="Type" class="sm:w-48!"><flux:select.option value="">Tous les types</flux:select.option>@foreach (\App\Enums\VehicleKind::cases() as $case)<flux:select.option value="{{ $case->value }}">{{ $case->label() }}</flux:select.option>@endforeach</flux:select>
        <flux:checkbox wire:model.live="archived" label="Archives" class="sm:ms-2" />
    </div>
    <div class="sheet overflow-x-auto" wire:loading.class="opacity-60" wire:target="search, kind, archived, gotoPage, nextPage, previousPage">
        @if ($vehicles->isEmpty())
            <x-empty :title="$search || $kind || $archived ? 'Aucun véhicule ne correspond' : 'Votre flotte est vide'">Ajoutez un véhicule, puis donnez-lui un boîtier GPS : ses positions arrivent aussitôt.</x-empty>
        @else
            <table class="grid-table">
                <thead><tr><th>Véhicule</th><th>État</th><th class="hidden md:table-cell">Chauffeur</th><th class="hidden w-[34%] lg:table-cell">Aujourd’hui</th><th class="hidden sm:table-cell">Dernière position</th><th><span class="sr-only">Actions</span></th></tr></thead>
                <tbody>
                    @foreach ($vehicles as $vehicle)
                        <tr wire:key="{{ $vehicle->id }}">
                            <td><a href="{{ route('vehicles.show', $vehicle) }}" wire:navigate class="font-medium underline-offset-4 hover:underline">{{ $vehicle->name }}</a> @if ($vehicle->is_demo)<x-demo />@endif<span class="block text-soft"><span class="reading">{{ $vehicle->plate }}</span>, {{ $vehicle->kind->label() }}</span></td>
                            <td><x-sign :presence="$presences[$vehicle->id]" /></td>
                            <td class="hidden md:table-cell">{{ $vehicle->assignment?->driver->name ?? '–' }}</td>
                            <td class="hidden lg:table-cell"><x-band :band="$bands[$vehicle->id] ?? []" :now="$dayNow" /></td>
                            <td class="hidden sm:table-cell">@if ($vehicle->state)<span class="block max-w-64 truncate">{{ $vehicle->state->place ?? 'Lieu sans nom' }}</span><span class="text-soft">{{ Say::ago($vehicle->state->recorded_at) }}</span>@else<span class="text-soft">{{ $vehicle->device ? 'Le boîtier n’a rien envoyé' : 'Pas de boîtier' }}</span>@endif</td>
                            <td class="text-end">@can('manage-fleet')<flux:button size="sm" variant="ghost" icon="pencil-square" wire:click="edit('{{ $vehicle->id }}')" aria-label="Modifier {{ $vehicle->name }}" />@endcan</td>
                        </tr>
                    @endforeach
                </tbody>
            </table>
        @endif
    </div>
    @if ($vehicles->hasPages())<flux:pagination :paginator="$vehicles" class="mt-4" />@endif
    @can('manage-fleet')@include('livewire.partials.vehicle-form', ['title' => $form->id ? 'Modifier le véhicule' : 'Ajouter un véhicule'])@endcan
</x-page>
