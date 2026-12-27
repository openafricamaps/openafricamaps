@php use App\Support\Say; @endphp
<div x-data="history(@js($data))" wire:ignore.self class="flex min-h-[calc(100dvh-3.5rem)] flex-col lg:h-dvh">
    <header class="flex flex-wrap items-end gap-3 border-b border-line bg-surface px-4 py-3 sm:px-6">
        <h1 class="me-auto self-center text-xl font-semibold">Historique</h1>
        <flux:select wire:model.live="vehicleId" aria-label="Véhicule" class="w-full sm:w-64!">
            @foreach ($vehicles as $one)<flux:select.option value="{{ $one->id }}">{{ $one->name }} · {{ $one->plate }}{{ $one->archived_at ? ' (archivé)' : '' }}</flux:select.option>@endforeach
        </flux:select>
        <div class="flex items-center gap-1">
            <flux:button wire:click="move(-1)" icon="chevron-left" aria-label="Jour d’avant" />
            <flux:input wire:model.live="date" type="date" max="{{ Say::now()->toDateString() }}" aria-label="Jour" class="w-40!" />
            <flux:button wire:click="move(1)" icon="chevron-right" aria-label="Jour d’après" :disabled="$day->isSameDay(Say::now())" />
        </div>
    </header>

    {{-- Sur un téléphone : la carte, le rejeu, puis la liste. --}}
    <div class="min-h-0 flex-1 max-lg:contents lg:grid lg:grid-cols-[minmax(0,1fr)_23.5rem]">
        <section class="relative max-lg:h-[42dvh]" aria-label="Carte" wire:ignore>
            <x-oam-map lang="fr" :center="$center" :zoom="$center ? 12 : null" label="Trajets du jour. Les mêmes trajets sont dans la liste." />
            <p x-cloak x-show="mapFailed" class="absolute inset-x-3 bottom-10 z-10 rounded-md border border-line-strong bg-surface px-3 py-2 text-sm">Une partie du fond de carte n’a pas pu être chargée.</p>
        </section>

        <section class="flex min-h-0 flex-col border-line bg-surface max-lg:order-last max-lg:flex-1 max-lg:border-t lg:border-s" aria-label="Trajets">
            <div class="flex items-baseline justify-between gap-3 border-b border-line px-4 py-3">
                <h2 class="font-medium">{{ $trips->count() }} trajet{{ $trips->count() > 1 ? 's' : '' }}, {{ Say::day($day) }}</h2>
                <p class="reading text-soft">{{ Say::distance((int) $trips->sum(fn ($trip) => $trip->distance())) }}</p>
            </div>
            <ol class="min-h-0 flex-1 overflow-y-auto overscroll-contain" wire:loading.class="opacity-50">
                @forelse ($trips as $trip)
                    <li class="border-b border-line" wire:key="{{ $trip->id }}">
                        <button type="button" x-on:click="choose('{{ $trip->id }}')" :aria-pressed="trip === '{{ $trip->id }}'" class="w-full border-s-4 py-3 ps-3 pe-4 text-start hover:bg-sunk" :class="trip === '{{ $trip->id }}' ? 'border-petrol bg-petrol-soft' : 'border-transparent'">
                            <span class="flex items-baseline justify-between gap-2"><span class="reading font-medium">{{ Say::time($trip->started_at) }} → {{ $trip->is_open ? 'en cours' : Say::time($trip->ended_at) }}</span><span class="reading">{{ Say::distance($trip->distance()) }}</span></span>
                            @if ($trip->is_open)<span class="mt-1 block text-[0.8125rem] text-soft">Les lieux et le tracé viennent à la fin du trajet.</span>
                            @else<span class="mt-1 block text-[0.8125rem]"><span class="text-soft">De</span> {{ $trip->place('start') }}</span>
                            <span class="block text-[0.8125rem]"><span class="text-soft">À</span> {{ $trip->place('end') }}</span>@endif
                            <span class="mt-1 block text-[0.8125rem] text-soft">{{ Say::hours($trip->moving_seconds) }} de conduite, @if ($trip->paused_seconds >= 60){{ Say::hours($trip->paused_seconds) }} de pause, @endif<span @class(['font-medium text-lost' => $vehicle && $trip->max_speed_kmh > $vehicle->speedLimit()])>{{ $trip->max_speed_kmh }} km/h au plus</span>{{ $trip->driver ? ", {$trip->driver->name}" : '' }}</span>
                            @if ($doubt = $trip->doubt())<span class="mt-0.5 block text-xs text-soft">{{ $doubt }}</span>@endif
                        </button>
                    </li>
                @empty
                    <li><x-empty title="Aucun trajet ce jour-là">{{ $vehicle === null ? 'Ajoutez d’abord un véhicule et son boîtier.' : 'Le véhicule n’a pas bougé, ou son boîtier n’a rien envoyé.' }}</x-empty></li>
                @endforelse
                @foreach ($alerts as $alert)
                    @if ($loop->first)<li class="px-4 pt-4 pb-1 text-sm font-medium">Alertes du jour</li>@endif
                    <li class="flex gap-3 border-b border-line px-4 py-2 text-sm" wire:key="a-{{ $alert->id }}"><span class="reading text-soft">{{ Say::time($alert->occurred_at) }}</span> {{ $alert->title }}</li>
                @endforeach
            </ol>
        </section>
    </div>

    {{-- La bande : la signature de l'application, ici en grand. --}}
    <section class="border-t border-line bg-surface px-4 pt-3 pb-4 sm:px-6" aria-label="Rejouer la journée">
        <div class="mb-2 flex flex-wrap items-center gap-x-4 gap-y-2">
            <button type="button" x-on:click="toggle()" x-bind:disabled="!track.length" class="inline-flex min-h-10 min-w-28 items-center justify-center gap-2 rounded-md bg-petrol px-3.5 text-sm font-medium text-on-petrol disabled:opacity-40">
                <flux:icon.play variant="micro" x-show="!playing" /><flux:icon.pause variant="micro" x-cloak x-show="playing" /><span x-text="playing ? 'Pause' : 'Rejouer'">Rejouer</span>
            </button>
            <div class="flex rounded-md border border-line-strong" role="group" aria-label="Vitesse du rejeu">
                @foreach ([30 => '30×', 60 => '60×', 300 => '300×'] as $rate => $label)<button type="button" x-on:click="rate = {{ $rate }}" :aria-pressed="rate === {{ $rate }}" class="reading min-h-9.5 px-3 text-sm" :class="rate === {{ $rate }} ? 'bg-petrol-soft font-medium' : 'text-soft'">{{ $label }}</button>@endforeach
            </div>
            <p class="reading text-lg" aria-live="off"><span x-text="clock(at)"></span> <span class="text-soft" x-text="speed === null ? 'pas de position' : speed + ' km/h'"></span></p>
            <p class="ms-auto hidden text-[0.8125rem] text-soft sm:block">Vitesse en haut, trajets en bas. En rouge : au-dessus de <span x-text="limit"></span> km/h.</p>
        </div>
        <div class="paper h-20 cursor-pointer select-none" x-on:pointerdown="$el.setPointerCapture($event.pointerId); pause(); seek($event)" x-on:pointermove="$event.buttons && seek($event)">
            <svg class="absolute inset-x-0 top-0 h-12 w-full" viewBox="0 0 1440 100" preserveAspectRatio="none" aria-hidden="true">
                <defs><clipPath id="over"><rect x="0" y="0" width="1440" :height="100 - (limit / top) * 100" /></clipPath></defs>
                <path :d="profile" fill="var(--stopped)" opacity="0.45" />
                <path :d="profile" fill="var(--lost)" clip-path="url(#over)" />
                <line x1="0" x2="1440" :y1="100 - (limit / top) * 100" :y2="100 - (limit / top) * 100" stroke="var(--lost)" stroke-dasharray="4 4" vector-effect="non-scaling-stroke" />
            </svg>
            <template x-for="one in trips" :key="one.id"><i class="bottom-1.5 h-5" :class="trip && trip !== one.id ? 'bg-line-strong' : 'drive'" :style="`left:${share(one.from)};width:${share(one.to - one.from)}`"></i></template>
            <i class="now inset-y-0" :style="`left:${share(at)}`"></i>
        </div>
        <p class="reading mt-1 flex justify-between text-xs text-soft" aria-hidden="true"><span>0 h</span><span>6 h</span><span>12 h</span><span>18 h</span><span>24 h</span></p>
        <input type="range" min="0" max="86399" step="60" x-model.number="at" x-on:input="pause()" aria-label="Heure de la journée" :aria-valuetext="hour(at)" class="mt-1 h-6 w-full accent-petrol">
    </section>
</div>
