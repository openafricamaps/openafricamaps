@php use App\Support\Say; $dayNow = \App\Fleet\Trips\DayBand::now(); $state = $vehicle->state; @endphp
<x-page :title="$vehicle->name" :back="route('vehicles')" backLabel="Véhicules">
    <x-slot:actions>
        @if ($state)<flux:button icon="map-pin" :href="route('live', ['vehicule' => $vehicle->id])" wire:navigate>Voir sur la carte</flux:button>@endif
        <flux:button icon="clock" :href="route('history', ['vehicule' => $vehicle->id])" wire:navigate>Historique</flux:button>
        @can('manage-fleet')
            <flux:dropdown align="end"><flux:button icon="ellipsis-horizontal" aria-label="Autres actions" /><flux:menu><flux:menu.item icon="pencil" wire:click="edit">Modifier</flux:menu.item><flux:modal.trigger name="archive"><flux:menu.item icon="archive-box">{{ $vehicle->archived_at ? 'Remettre en service' : 'Archiver' }}</flux:menu.item></flux:modal.trigger></flux:menu></flux:dropdown>
        @endcan
    </x-slot:actions>
    <p class="-mt-3 mb-5 flex flex-wrap items-center gap-x-4 gap-y-1 text-soft"><span class="reading text-ink">{{ $vehicle->plate }}</span><span>{{ $vehicle->kind->label() }}{{ $vehicle->model ? ", {$vehicle->model}" : '' }}{{ $vehicle->year ? ", {$vehicle->year}" : '' }}</span><x-sign :presence="$presence" class="text-ink" />@if ($vehicle->is_demo)<x-demo />@endif @if ($vehicle->archived_at)<span class="text-lost">Archivé {{ Say::day($vehicle->archived_at) }}</span>@endif</p>

    <div class="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <div class="space-y-5">
            <section class="sheet px-4 py-4 sm:px-5" aria-labelledby="days">
                <h2 id="days" class="mb-3 font-semibold">Quatorze jours</h2>
                <ol class="space-y-1.5">
                    @foreach ($days as $index => $one)
                        <li><a href="{{ route('history', ['vehicule' => $vehicle->id, 'jour' => $one['day']->toDateString()]) }}" wire:navigate class="grid grid-cols-[5.5rem_minmax(0,1fr)_4.5rem] items-center gap-3 rounded-sm py-0.5 hover:bg-sunk"><span class="truncate text-sm text-soft">{{ $index === 0 ? 'Aujourd’hui' : ucfirst($one['day']->locale('fr')->isoFormat('ddd D MMM')) }}</span><x-band :band="$one['band']" :now="$index === 0 ? $dayNow : null" /><span class="reading text-end text-sm">{{ $one['meters'] ? Say::distance($one['meters']) : '–' }}</span></a></li>
                    @endforeach
                </ol>
                <p class="reading mt-1.5 grid grid-cols-[5.5rem_minmax(0,1fr)_4.5rem] gap-3 text-xs text-soft" aria-hidden="true"><span></span><span class="flex justify-between"><span>0 h</span><span>6 h</span><span>12 h</span><span>18 h</span><span>24 h</span></span></p>
            </section>
            <section class="sheet" aria-labelledby="trips">
                <h2 id="trips" class="border-b border-line px-4 py-3 font-semibold sm:px-5">Derniers trajets</h2>
                @forelse ($trips as $trip)
                    <a href="{{ route('history', ['vehicule' => $vehicle->id, 'jour' => $trip->started_at->setTimezone(Say::zone())->toDateString()]) }}" wire:navigate class="grid gap-x-4 border-b border-line px-4 py-3 last:border-b-0 hover:bg-sunk sm:grid-cols-[9.5rem_minmax(0,1fr)_auto] sm:px-5"><span class="text-soft">{{ ucfirst(Say::day($trip->started_at)) }}, <span class="reading text-ink">{{ Say::time($trip->started_at) }}</span></span><span class="min-w-0"><span class="block truncate">{{ ucfirst($trip->place('start')) }}</span><span class="block truncate text-soft">→ {{ $trip->is_open ? 'en route' : $trip->place('end') }}</span></span><span class="reading sm:text-end">{{ Say::distance($trip->distance()) }}<span class="text-soft sm:block"> {{ Say::hours($trip->moving_seconds) }}</span></span></a>
                @empty<x-empty title="Aucun trajet en quatorze jours">Les trajets se découpent seuls, à partir des positions du boîtier.</x-empty>@endforelse
            </section>
        </div>
        <div class="space-y-5">
            <section class="sheet px-4 py-4">
                <h2 class="mb-3 font-semibold">Chauffeur</h2>
                @can('assign-drivers')
                    @if ($vehicle->archived_at)<p class="text-soft">Un véhicule archivé n’a pas de chauffeur.</p>@else
                    <form wire:submit="assign" class="flex gap-2"><flux:select wire:model="driverId" aria-label="Chauffeur"><flux:select.option value="">Personne</flux:select.option>@foreach ($drivers as $driver)<flux:select.option value="{{ $driver->id }}">{{ $driver->name }}{{ $driver->assignment && $driver->assignment->vehicle_id !== $vehicle->id ? " ({$driver->assignment->vehicle->name})" : '' }}</flux:select.option>@endforeach</flux:select><flux:button type="submit">Affecter</flux:button></form>@endif
                @else<p>{{ $vehicle->assignment?->driver->name ?? 'Personne' }}</p>@endcan
                @if ($vehicle->assignment)<p class="mt-2 text-sm text-soft">Depuis {{ Say::moment($vehicle->assignment->started_at) }}.@if ($vehicle->assignment->driver->phone) <a class="reading text-petrol underline underline-offset-4" href="tel:{{ str_replace(' ', '', $vehicle->assignment->driver->phone) }}">{{ $vehicle->assignment->driver->phone }}</a>@endif</p>@endif
            </section>
            <section class="sheet px-4 py-4">
                <h2 class="mb-2 font-semibold">Boîtier GPS</h2>
                @if ($vehicle->device)<p>{{ $vehicle->device->name }}</p><p class="text-sm text-soft">{{ $vehicle->device->last_seen_at ? 'Dernier envoi '.Say::ago($vehicle->device->last_seen_at) : 'N’a encore rien envoyé' }}.</p>
                @else<p class="text-soft">Aucun. @can('manage-fleet')<a href="{{ route('devices') }}" wire:navigate class="text-petrol underline underline-offset-4">Installer un boîtier</a>@endcan</p>@endif
                <p class="mt-2 text-sm text-soft">Vitesse à ne pas dépasser : {{ $vehicle->speedLimit() }} km/h.</p>
            </section>
            <section class="sheet px-4 py-4">
                <div class="mb-2 flex items-center justify-between"><h2 class="font-semibold">Documents</h2><a href="{{ route('documents', ['vehicule' => $vehicle->id]) }}" wire:navigate class="text-sm text-petrol underline underline-offset-4">Gérer</a></div>
                <ul class="space-y-1.5 text-sm">@forelse ($documents as $document)<li class="flex justify-between gap-3"><span>{{ $document->kind->label() }}</span><x-expiry :document="$document" /></li>@empty<li class="text-soft">Aucun document.</li>@endforelse</ul>
            </section>
            <section class="sheet px-4 py-4">
                <div class="mb-2 flex items-center justify-between"><h2 class="font-semibold">Incidents</h2>@can('manage-incidents')<a href="{{ route('incidents', ['nouveau' => $vehicle->id]) }}" wire:navigate class="text-sm text-petrol underline underline-offset-4">Déclarer</a>@endcan</div>
                <ul class="space-y-1.5 text-sm">@forelse ($incidents as $incident)<li><a href="{{ route('incidents.show', $incident) }}" wire:navigate class="flex justify-between gap-3 underline-offset-4 hover:underline"><span class="min-w-0 truncate">{{ $incident->title }}</span><span class="shrink-0 text-soft">{{ $incident->status->label() }}</span></a></li>@empty<li class="text-soft">Aucun incident.</li>@endforelse</ul>
            </section>
            <section class="sheet px-4 py-4">
                <div class="mb-2 flex items-center justify-between"><h2 class="font-semibold">Dernières alertes</h2><a href="{{ route('alerts', ['vehicule' => $vehicle->id, 'etat' => 'all']) }}" wire:navigate class="text-sm text-petrol underline underline-offset-4">Toutes</a></div>
                <ul class="space-y-1.5 text-sm">@forelse ($alerts as $alert)<li class="flex justify-between gap-3"><span class="min-w-0 truncate">{{ $alert->title }}</span><span class="shrink-0 text-soft">{{ Say::day($alert->occurred_at) }}</span></li>@empty<li class="text-soft">Aucune alerte.</li>@endforelse</ul>
            </section>
        </div>
    </div>
    @can('manage-fleet')
        @include('livewire.partials.vehicle-form', ['title' => 'Modifier le véhicule'])
        <flux:modal name="archive" class="w-full md:w-96"><div class="space-y-4"><flux:heading size="lg">{{ $vehicle->archived_at ? 'Remettre en service ?' : 'Archiver ce véhicule ?' }}</flux:heading><flux:text>{{ $vehicle->archived_at ? 'Il revient dans les listes et sur la carte.' : 'Il quitte la carte et les listes, et n’a plus de chauffeur. Son historique reste.' }}</flux:text><div class="flex justify-end gap-2"><flux:modal.close><flux:button variant="ghost">Annuler</flux:button></flux:modal.close><flux:button variant="primary" wire:click="archive">{{ $vehicle->archived_at ? 'Remettre en service' : 'Archiver' }}</flux:button></div></div></flux:modal>
    @endcan
</x-page>
