<x-page title="Chauffeurs" :lead="$drivers->total().' personne'.($drivers->total() > 1 ? 's' : '')">
    <x-slot:actions>@can('manage-fleet')<flux:button variant="primary" icon="plus" wire:click="open">Ajouter un chauffeur</flux:button>@endcan</x-slot:actions>
    <div class="mb-3 grid items-center gap-2 sm:flex"><flux:input wire:model.live.debounce.300ms="search" icon="magnifying-glass" placeholder="Nom ou téléphone" aria-label="Chercher" clearable class="sm:w-72!" /><flux:checkbox wire:model.live="archived" label="Archives" class="sm:ms-2" /></div>
    <div class="sheet overflow-x-auto">
        @if ($drivers->isEmpty())<x-empty :title="$search || $archived ? 'Personne ne correspond' : 'Aucun chauffeur'">Ajoutez les personnes qui conduisent : chaque trajet gardera le nom de celle qui était au volant.</x-empty>
        @else
            <table class="grid-table">
                <thead><tr><th>Nom</th><th>Véhicule</th><th class="hidden sm:table-cell">Téléphone</th><th class="hidden md:table-cell">Permis</th><th><span class="sr-only">Actions</span></th></tr></thead>
                <tbody>@foreach ($drivers as $driver)
                    <tr wire:key="{{ $driver->id }}">
                        <td class="font-medium">{{ $driver->name }} @if ($driver->is_demo)<x-demo />@endif</td>
                        <td>@if ($driver->assignment)<a href="{{ route('vehicles.show', $driver->assignment->vehicle) }}" wire:navigate class="underline-offset-4 hover:underline">{{ $driver->assignment->vehicle->name }}</a>@else<span class="text-soft">Aucun</span>@endif</td>
                        <td class="hidden sm:table-cell">@if ($driver->phone)<a class="reading underline-offset-4 hover:underline" href="tel:{{ str_replace(' ', '', $driver->phone) }}">{{ $driver->phone }}</a>@else<span class="text-soft">–</span>@endif</td>
                        <td class="hidden md:table-cell"><span class="reading">{{ $driver->licence_number ?? '–' }}</span>@if ($driver->licence_expires_on)<span @class(['block text-sm', 'font-medium text-lost' => $driver->licence_expires_on->isPast(), 'font-medium text-idling' => ! $driver->licence_expires_on->isPast() && $driver->licence_expires_on <= $soon, 'text-soft' => $driver->licence_expires_on > $soon])>{{ $driver->licence_expires_on->isPast() ? 'Expiré le' : 'Valable jusqu’au' }} {{ $driver->licence_expires_on->locale('fr')->isoFormat('D MMM YYYY') }}</span>@endif</td>
                        <td class="text-end">@can('manage-fleet')<flux:dropdown align="end"><flux:button size="sm" variant="ghost" icon="ellipsis-horizontal" aria-label="Actions sur {{ $driver->name }}" /><flux:menu><flux:menu.item icon="pencil" wire:click="open('{{ $driver->id }}')">Modifier</flux:menu.item><flux:menu.item icon="archive-box" wire:click="archive('{{ $driver->id }}')">{{ $driver->archived_at ? 'Remettre dans la liste' : 'Archiver' }}</flux:menu.item></flux:menu></flux:dropdown>@endcan</td>
                    </tr>@endforeach
                </tbody>
            </table>
        @endif
    </div>
    @if ($drivers->hasPages())<flux:pagination :paginator="$drivers" class="mt-4" />@endif
    @can('manage-fleet')
        <flux:modal name="driver" class="w-full md:w-[28rem]"><form wire:submit="save" class="space-y-5">
            <flux:heading size="lg">{{ $driverId ? 'Modifier le chauffeur' : 'Ajouter un chauffeur' }}</flux:heading>
            <flux:input wire:model="name" label="Nom" required />
            <flux:input wire:model="phone" type="tel" label="Téléphone" badge="Facultatif" placeholder="+223 70 00 00 00" />
            <div class="grid gap-5 sm:grid-cols-2"><flux:input wire:model="licence_number" label="Numéro de permis" badge="Facultatif" /><flux:input wire:model="licence_expires_on" type="date" label="Valable jusqu’au" badge="Facultatif" /></div>
            <div class="flex justify-end gap-2"><flux:modal.close><flux:button variant="ghost">Annuler</flux:button></flux:modal.close><flux:button type="submit" variant="primary">Enregistrer</flux:button></div>
        </form></flux:modal>
    @endcan
</x-page>
