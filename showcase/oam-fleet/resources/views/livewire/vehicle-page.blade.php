@php use App\Support\Say; $state = $vehicle->state; $farthest = max(1, ...array_column($days, 'meters')); @endphp
<x-page :title="$vehicle->name" :back="route('vehicles')" backLabel="Véhicules">
    <x-slot:actions>
        @if ($state)<flux:button icon="map-pin" :href="route('live', ['vehicule' => $vehicle->id])" wire:navigate>Voir sur la carte</flux:button>@endif
        <flux:button icon="clock" :href="route('history', ['vehicule' => $vehicle->id])" wire:navigate>Historique</flux:button>
        @can('manage-fleet')
            <flux:dropdown align="end"><flux:button icon="ellipsis-horizontal" aria-label="Autres actions" /><flux:menu><flux:menu.item icon="pencil" wire:click="edit">Modifier</flux:menu.item><flux:modal.trigger name="archive"><flux:menu.item icon="archive-box">{{ $vehicle->archived_at ? 'Remettre en service' : 'Archiver' }}</flux:menu.item></flux:modal.trigger></flux:menu></flux:dropdown>
        @endcan
    </x-slot:actions>
    <x-slot:meta>
        <flux:text>{{ $vehicle->plate }}, {{ $vehicle->kind->label() }}{{ $vehicle->model ? ", {$vehicle->model}" : '' }}{{ $vehicle->year ? ", {$vehicle->year}" : '' }}</flux:text>
        <x-sign :presence="$presence" />
        @if ($vehicle->is_demo)<x-demo />@endif
        @if ($vehicle->archived_at)<flux:badge size="sm" color="red" icon="archive-box">Archivé {{ Say::day($vehicle->archived_at) }}</flux:badge>@endif
    </x-slot:meta>

    <div class="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div class="space-y-6">
            <flux:card>
                <flux:heading size="lg" level="2" class="mb-2">Derniers trajets</flux:heading>
                @if ($trips->isEmpty())
                    <x-empty icon="map" title="Aucun trajet en quatorze jours">Les trajets se découpent seuls, à partir des positions du boîtier.</x-empty>
                @else
                    <flux:table bleed>
                        <flux:table.columns>
                            <flux:table.column class="hidden sm:table-cell">Départ</flux:table.column>
                            <flux:table.column class="max-sm:ps-6!">Trajet</flux:table.column>
                            <flux:table.column align="end">Distance</flux:table.column>
                        </flux:table.columns>
                        <flux:table.rows>
                            @foreach ($trips as $trip)
                                <flux:table.row :key="$trip->id">
                                    <flux:table.cell class="hidden sm:table-cell"><flux:link :href="route('history', ['vehicule' => $vehicle->id, 'jour' => $trip->started_at->setTimezone(Say::zone())->toDateString()])" wire:navigate variant="ghost" :accent="false">{{ ucfirst(Say::day($trip->started_at)) }}, {{ Say::time($trip->started_at) }}</flux:link></flux:table.cell>
                                    <flux:table.cell class="whitespace-normal max-sm:ps-6! sm:min-w-56"><div class="sm:hidden"><flux:link :href="route('history', ['vehicule' => $vehicle->id, 'jour' => $trip->started_at->setTimezone(Say::zone())->toDateString()])" wire:navigate variant="ghost" :accent="false">{{ ucfirst(Say::day($trip->started_at)) }}, {{ Say::time($trip->started_at) }}</flux:link></div>{{ ucfirst($trip->place('start')) }}<flux:text>→ {{ $trip->is_open ? 'en route' : $trip->place('end') }}</flux:text></flux:table.cell>
                                    <flux:table.cell variant="strong" align="end">{{ Say::distance($trip->distance()) }}<flux:text>{{ Say::hours($trip->moving_seconds) }}</flux:text></flux:table.cell>
                                </flux:table.row>
                            @endforeach
                        </flux:table.rows>
                    </flux:table>
                @endif
            </flux:card>
            <flux:card>
                <flux:heading size="lg" level="2" class="mb-2">Quatorze jours</flux:heading>
                <flux:table bleed class="relative">
                    <flux:table.columns>
                        <flux:table.column>Jour</flux:table.column>
                        <flux:table.column align="end">Trajets</flux:table.column>
                        <flux:table.column align="end" class="hidden sm:table-cell">Conduite</flux:table.column>
                        <flux:table.column class="w-full"><span class="sr-only">Part du plus long jour</span></flux:table.column>
                        <flux:table.column align="end">Distance</flux:table.column>
                    </flux:table.columns>
                    <flux:table.rows>
                        @foreach ($days as $index => $one)
                            <flux:table.row :key="$one['day']->toDateString()">
                                <flux:table.cell><flux:link :href="route('history', ['vehicule' => $vehicle->id, 'jour' => $one['day']->toDateString()])" wire:navigate variant="ghost" :accent="false">{{ $index === 0 ? 'Aujourd’hui' : ucfirst($one['day']->locale('fr')->isoFormat('ddd D MMM')) }}</flux:link></flux:table.cell>
                                <flux:table.cell align="end">{{ $one['trips'] ?: '–' }}</flux:table.cell>
                                <flux:table.cell align="end" class="hidden sm:table-cell">{{ $one['trips'] ? Say::hours($one['seconds']) : '–' }}</flux:table.cell>
                                <flux:table.cell><flux:progress :value="$one['meters']" :max="$farthest" aria-hidden="true" /></flux:table.cell>
                                <flux:table.cell variant="strong" align="end">{{ $one['meters'] ? Say::distance($one['meters']) : '–' }}</flux:table.cell>
                            </flux:table.row>
                        @endforeach
                    </flux:table.rows>
                </flux:table>
            </flux:card>
        </div>
        <div class="space-y-6">
            <x-section title="Chauffeur">
                <flux:card size="sm" class="space-y-3">
                    @can('assign-drivers')
                        @if ($vehicle->archived_at)<flux:text>Un véhicule archivé n’a pas de chauffeur.</flux:text>
                        @else<form wire:submit="assign" class="flex gap-2"><flux:select wire:model="driverId" aria-label="Chauffeur"><flux:select.option value="">Personne</flux:select.option>@foreach ($drivers as $driver)<flux:select.option value="{{ $driver->id }}">{{ $driver->name }}{{ $driver->assignment && $driver->assignment->vehicle_id !== $vehicle->id ? " ({$driver->assignment->vehicle->name})" : '' }}</flux:select.option>@endforeach</flux:select><flux:button type="submit">Affecter</flux:button></form>@endif
                    @else<flux:heading>{{ $vehicle->assignment?->driver->name ?? 'Personne' }}</flux:heading>@endcan
                    @if ($vehicle->assignment)<flux:text>Depuis {{ Say::moment($vehicle->assignment->started_at) }}.@if ($vehicle->assignment->driver->phone) <flux:link href="tel:{{ str_replace(' ', '', $vehicle->assignment->driver->phone) }}">{{ $vehicle->assignment->driver->phone }}</flux:link>@endif</flux:text>@endif
                </flux:card>
            </x-section>
            <x-section title="Boîtier GPS">
                <flux:item.group>
                    <flux:item>
                        <flux:item.media><flux:icon.signal class="size-5 text-zinc-400" /></flux:item.media>
                        <flux:item.heading>{{ $vehicle->device->name ?? 'Aucun boîtier' }}</flux:item.heading>
                        @if ($vehicle->device)<flux:item.subheading>{{ $vehicle->device->last_seen_at ? 'Dernier envoi '.Say::ago($vehicle->device->last_seen_at) : 'N’a encore rien envoyé' }}.</flux:item.subheading>
                        @else @can('manage-fleet')<flux:item.actions><flux:button size="sm" :href="route('devices')" wire:navigate>Installer</flux:button></flux:item.actions>@endcan @endif
                    </flux:item>
                    <flux:item>
                        <flux:item.media><flux:icon.bolt class="size-5 text-zinc-400" /></flux:item.media>
                        <flux:item.heading>Vitesse à ne pas dépasser</flux:item.heading>
                        <flux:item.actions><flux:badge size="sm">{{ $vehicle->speedLimit() }} km/h</flux:badge></flux:item.actions>
                    </flux:item>
                </flux:item.group>
            </x-section>
            <x-section title="Documents" :href="route('documents', ['vehicule' => $vehicle->id])" link="Gérer">
                @if ($documents->isEmpty())<flux:card size="sm"><flux:text>Aucun document.</flux:text></flux:card>
                @else<flux:item.group>@foreach ($documents as $document)<flux:item wire:key="{{ $document->id }}"><flux:item.heading>{{ $document->kind->label() }}</flux:item.heading><flux:item.actions><x-expiry :document="$document" /></flux:item.actions></flux:item>@endforeach</flux:item.group>@endif
            </x-section>
            <x-section title="Incidents" :href="auth()->user()->can('manage-incidents') ? route('incidents', ['nouveau' => $vehicle->id]) : null" link="Déclarer">
                @if ($incidents->isEmpty())<flux:card size="sm"><flux:text>Aucun incident.</flux:text></flux:card>
                @else<flux:item.group>@foreach ($incidents as $incident)<flux:item wire:key="{{ $incident->id }}"><flux:item.heading><flux:link :href="route('incidents.show', $incident)" wire:navigate variant="ghost" :accent="false">{{ $incident->title }}</flux:link></flux:item.heading><flux:item.actions><flux:badge size="sm" :color="$incident->status->color()">{{ $incident->status->label() }}</flux:badge></flux:item.actions></flux:item>@endforeach</flux:item.group>@endif
            </x-section>
            <x-section title="Dernières alertes" :href="route('alerts', ['vehicule' => $vehicle->id, 'etat' => 'all'])" link="Toutes">
                @if ($alerts->isEmpty())<flux:card size="sm"><flux:text>Aucune alerte.</flux:text></flux:card>
                @else<flux:item.group>@foreach ($alerts as $alert)<flux:item wire:key="{{ $alert->id }}"><flux:item.media><flux:icon :icon="$alert->type->icon()" class="size-5 text-zinc-400" /></flux:item.media><flux:item.heading>{{ $alert->title }}</flux:item.heading><flux:item.subheading>{{ ucfirst(Say::moment($alert->occurred_at)) }}</flux:item.subheading></flux:item>@endforeach</flux:item.group>@endif
            </x-section>
        </div>
    </div>
    @can('manage-fleet')
        @include('livewire.partials.vehicle-form', ['title' => 'Modifier le véhicule'])
        <flux:modal name="archive" class="w-full md:w-96"><div class="space-y-4"><flux:heading size="lg">{{ $vehicle->archived_at ? 'Remettre en service ?' : 'Archiver ce véhicule ?' }}</flux:heading><flux:text>{{ $vehicle->archived_at ? 'Il revient dans les listes et sur la carte.' : 'Il quitte la carte et les listes, et n’a plus de chauffeur. Son historique reste.' }}</flux:text><div class="flex justify-end gap-2"><flux:modal.close><flux:button variant="ghost">Annuler</flux:button></flux:modal.close><flux:button variant="primary" wire:click="archive">{{ $vehicle->archived_at ? 'Remettre en service' : 'Archiver' }}</flux:button></div></div></flux:modal>
    @endcan
</x-page>
