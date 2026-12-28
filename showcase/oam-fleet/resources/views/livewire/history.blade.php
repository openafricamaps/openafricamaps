@php use App\Support\Say; @endphp
<div x-data="history(@js($data))" wire:ignore.self class="flex flex-col gap-4 lg:h-[calc(100dvh-4rem)]">
    <div class="flex flex-wrap items-center gap-3">
        <flux:heading size="xl" level="1" class="me-auto">Historique</flux:heading>
        <flux:select wire:model.live="vehicleId" aria-label="Véhicule" class="w-full sm:w-64!">
            @foreach ($vehicles as $one)<flux:select.option value="{{ $one->id }}">{{ $one->name }} · {{ $one->plate }}{{ $one->archived_at ? ' (archivé)' : '' }}</flux:select.option>@endforeach
        </flux:select>
        <div class="flex items-center gap-1">
            <flux:button wire:click="move(-1)" icon="chevron-left" aria-label="Jour d’avant" />
            <flux:input wire:model.live="date" type="date" max="{{ Say::now()->toDateString() }}" aria-label="Jour" class="w-40!" />
            <flux:button wire:click="move(1)" icon="chevron-right" aria-label="Jour d’après" :disabled="$day->isSameDay(Say::now())" />
        </div>
    </div>

    {{-- Sur un téléphone : la carte, le rejeu, puis la liste. --}}
    <div class="grid min-h-0 gap-4 lg:flex-1 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div class="flex min-h-0 min-w-0 flex-col gap-4" wire:ignore>
            <flux:card class="h-[42dvh] overflow-hidden p-0! lg:h-auto lg:min-h-0 lg:flex-1" role="region" aria-label="Carte">
                <x-oam-map lang="fr" :center="$center" :zoom="$center ? 12 : null" label="Trajets du jour. Les mêmes trajets sont dans la liste." />
            </flux:card>
            <flux:callout x-cloak x-show="mapFailed" variant="warning" icon="map">Une partie du fond de carte n’a pas pu être chargée.</flux:callout>
            <flux:card size="sm" class="space-y-3" role="region" aria-label="Rejouer la journée">
                <div class="flex flex-wrap items-center gap-3">
                    <flux:button variant="primary" x-on:click="toggle()" x-bind:disabled="!track.length" class="min-w-28">
                        <flux:icon.play variant="micro" x-show="!playing" /><flux:icon.pause variant="micro" x-cloak x-show="playing" /><span x-text="playing ? 'Pause' : 'Rejouer'">Rejouer</span>
                    </flux:button>
                    <flux:radio.group variant="segmented" x-model="rate" aria-label="Vitesse du rejeu">
                        @foreach (['30', '60', '300'] as $rate)<flux:radio value="{{ $rate }}">{{ $rate }}×</flux:radio>@endforeach
                    </flux:radio.group>
                    <flux:heading size="lg" class="tabular-nums" x-text="clock(at)" />
                    <flux:badge x-cloak x-show="speed === null">Pas de position</flux:badge>
                    <flux:badge x-cloak x-show="speed !== null && speed <= limit" color="green" icon="play"><span x-text="speed + ' km/h'"></span></flux:badge>
                    <flux:badge x-cloak x-show="speed > limit" color="red" icon="bolt"><span x-text="speed + ' km/h'"></span></flux:badge>
                </div>
                <flux:input type="range" class:input="appearance-auto! accent-(--color-accent)" min="0" max="86399" step="60" x-model.number="at" x-on:input="pause()" aria-label="Heure de la journée" x-bind:aria-valuetext="hour(at)" />
                <flux:text size="sm">Sur la carte, en rouge : au-dessus de <span x-text="limit"></span> km/h.</flux:text>
            </flux:card>
        </div>

        <section class="flex min-h-0 min-w-0 flex-col gap-4 lg:overflow-y-auto" aria-label="Trajets" wire:loading.class="opacity-50">
            <div class="flex items-center justify-between gap-3">
                <flux:heading size="lg" level="2">{{ $trips->count() }} trajet{{ $trips->count() > 1 ? 's' : '' }}, {{ Say::day($day) }}</flux:heading>
                <flux:text>{{ Say::distance((int) $trips->sum(fn ($trip) => $trip->distance())) }}</flux:text>
            </div>
            @if ($trips->isEmpty())
                <flux:card><x-empty icon="map" title="Aucun trajet ce jour-là">{{ $vehicle === null ? 'Ajoutez d’abord un véhicule et son boîtier.' : 'Le véhicule n’a pas bougé, ou son boîtier n’a rien envoyé.' }}</x-empty></flux:card>
            @else
                <flux:item.group>
                    @foreach ($trips as $trip)
                        <flux:item wire:key="{{ $trip->id }}" role="button" tabindex="0" class="cursor-pointer hover:bg-zinc-50 dark:hover:bg-white/5" x-bind:aria-pressed="trip === '{{ $trip->id }}'" x-bind:class="trip === '{{ $trip->id }}' && 'bg-zinc-100! dark:bg-white/10!'"
                            x-on:click="choose('{{ $trip->id }}')" x-on:keydown.enter="choose('{{ $trip->id }}')" x-on:keydown.space.prevent="choose('{{ $trip->id }}')">
                            <flux:item.heading>{{ Say::time($trip->started_at) }} → {{ $trip->is_open ? 'en cours' : Say::time($trip->ended_at) }}</flux:item.heading>
                            <flux:item.subheading>
                                @if ($trip->is_open)<span class="block">Les lieux et le tracé viennent à la fin du trajet.</span>
                                @else<span class="block">De {{ $trip->place('start') }}</span><span class="block">À {{ $trip->place('end') }}</span>@endif
                                <span class="block">{{ Say::hours($trip->moving_seconds) }} de conduite{{ $trip->paused_seconds >= 60 ? ', '.Say::hours($trip->paused_seconds).' de pause' : '' }}{{ $trip->driver ? ", {$trip->driver->name}" : '' }}</span>
                                @if ($doubt = $trip->doubt())<span class="block">{{ $doubt }}</span>@endif
                            </flux:item.subheading>
                            <flux:item.actions class="flex-col items-end!">
                                <flux:badge size="sm">{{ Say::distance($trip->distance()) }}</flux:badge>
                                @if ($vehicle && $trip->max_speed_kmh > $vehicle->speedLimit())<flux:badge size="sm" color="red" icon="bolt">{{ $trip->max_speed_kmh }} km/h au plus</flux:badge>
                                @else<flux:badge size="sm">{{ $trip->max_speed_kmh }} km/h au plus</flux:badge>@endif
                            </flux:item.actions>
                        </flux:item>
                    @endforeach
                </flux:item.group>
            @endif
            @if ($alerts->isNotEmpty())
                <x-section title="Alertes du jour">
                    <flux:item.group>
                        @foreach ($alerts as $alert)
                            <flux:item wire:key="a-{{ $alert->id }}"><flux:item.media><flux:icon :icon="$alert->type->icon()" class="size-5 text-zinc-400" /></flux:item.media><flux:item.heading>{{ $alert->title }}</flux:item.heading><flux:item.subheading>{{ Say::time($alert->occurred_at) }}</flux:item.subheading></flux:item>
                        @endforeach
                    </flux:item.group>
                </x-section>
            @endif
        </section>
    </div>
</div>
