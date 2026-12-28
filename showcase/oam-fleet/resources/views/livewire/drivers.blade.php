<x-page title="Chauffeurs" :lead="$drivers->total().' personne'.($drivers->total() > 1 ? 's' : '')">
    <x-slot:actions>@can('manage-fleet')<flux:button variant="primary" icon="plus" wire:click="open">Ajouter un chauffeur</flux:button>@endcan</x-slot:actions>
    <div class="mb-4 grid items-center gap-2 sm:flex"><flux:input wire:model.live.debounce.300ms="search" icon="magnifying-glass" placeholder="Nom ou téléphone" aria-label="Chercher" clearable class="sm:w-72!" /><flux:checkbox wire:model.live="archived" label="Archives" class="sm:ms-2" /></div>
    <flux:card>
        @if ($drivers->isEmpty())
            <x-empty icon="identification" :title="$search || $archived ? 'Personne ne correspond' : 'Aucun chauffeur'">Ajoutez les personnes qui conduisent : chaque trajet gardera le nom de celle qui était au volant.</x-empty>
        @else
            <flux:table bleed class="relative" :paginate="$drivers->hasPages() ? $drivers : null">
                <flux:table.columns>
                    <flux:table.column>Nom</flux:table.column>
                    <flux:table.column>Véhicule</flux:table.column>
                    <flux:table.column class="hidden sm:table-cell">Téléphone</flux:table.column>
                    <flux:table.column class="hidden md:table-cell">Permis</flux:table.column>
                    <flux:table.column><span class="sr-only">Actions</span></flux:table.column>
                </flux:table.columns>
                <flux:table.rows>
                    @foreach ($drivers as $driver)
                        <flux:table.row :key="$driver->id">
                            <flux:table.cell variant="strong">{{ $driver->name }} @if ($driver->is_demo)<x-demo />@endif</flux:table.cell>
                            <flux:table.cell>@if ($driver->assignment)<flux:link :href="route('vehicles.show', $driver->assignment->vehicle)" wire:navigate variant="subtle">{{ $driver->assignment->vehicle->name }}</flux:link>@else Aucun @endif</flux:table.cell>
                            <flux:table.cell class="hidden sm:table-cell">@if ($driver->phone)<flux:link href="tel:{{ str_replace(' ', '', $driver->phone) }}" variant="subtle">{{ $driver->phone }}</flux:link>@else – @endif</flux:table.cell>
                            <flux:table.cell class="hidden md:table-cell">
                                {{ $driver->licence_number ?? '–' }}
                                @if ($driver->licence_expires_on)
                                    @php [$color, $icon] = match (true) { $driver->licence_expires_on->isPast() => ['red', 'exclamation-circle'], $driver->licence_expires_on <= $soon => ['amber', 'clock'], default => ['zinc', 'calendar-days'] }; @endphp
                                    <flux:badge size="sm" :$color :$icon inset="top bottom" class="ms-2">{{ $driver->licence_expires_on->isPast() ? 'Expiré le' : 'Jusqu’au' }} {{ $driver->licence_expires_on->locale('fr')->isoFormat('D MMM YYYY') }}</flux:badge>
                                @endif
                            </flux:table.cell>
                            <flux:table.cell align="end">
                                @can('manage-fleet')
                                    <flux:dropdown align="end">
                                        <flux:button size="sm" variant="ghost" icon="ellipsis-horizontal" inset="top bottom" aria-label="Actions sur {{ $driver->name }}" />
                                        <flux:menu>
                                            <flux:menu.item icon="pencil" wire:click="open('{{ $driver->id }}')">Modifier</flux:menu.item>
                                            <flux:menu.item icon="archive-box" wire:click="archive('{{ $driver->id }}')">{{ $driver->archived_at ? 'Remettre dans la liste' : 'Archiver' }}</flux:menu.item>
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
