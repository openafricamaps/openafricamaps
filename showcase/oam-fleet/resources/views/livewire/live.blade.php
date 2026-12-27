<div x-data="live(@js($data))" x-on:vehicle-clicked.window="tab = 'fleet'; pick($event.detail)" wire:ignore
    class="grid h-[calc(100dvh-3.5rem)] grid-rows-[minmax(0,42%)_minmax(0,1fr)] lg:h-dvh lg:grid-cols-[23.5rem_minmax(0,1fr)] lg:grid-rows-1">
    <h1 class="sr-only">En direct</h1>

    {{-- ── La colonne ─────────────────────────────────────────── --}}
    <section class="order-2 flex min-h-0 flex-col border-line bg-surface max-lg:border-t lg:order-1 lg:border-e" aria-label="Flotte">
        <div class="flex items-center justify-between gap-3 border-b border-line px-4 pt-2.5">
            <div class="flex gap-5" role="tablist" aria-label="Vue">
                @foreach (['fleet' => 'Flotte', 'alerts' => 'Alertes', 'near' => 'Au plus près'] as $key => $label)
                    <button type="button" role="tab" id="tab-{{ $key }}" aria-controls="panel-{{ $key }}" :aria-selected="tab === '{{ $key }}'" :tabindex="tab === '{{ $key }}' ? 0 : -1"
                        x-on:click="tab = '{{ $key }}'" x-on:keydown.right="$el.nextElementSibling?.click(); $el.nextElementSibling?.focus()" x-on:keydown.left="$el.previousElementSibling?.click(); $el.previousElementSibling?.focus()"
                        class="min-h-10 border-b-2 pb-1 text-sm font-medium" :class="tab === '{{ $key }}' ? 'border-petrol text-ink' : 'border-transparent text-soft hover:text-ink'">{{ $label }}@if ($key === 'alerts') <span class="reading" x-text="alerts.length || ''"></span>@endif</button>
                @endforeach
            </div>
            <p class="flex items-center gap-1.5 pb-1 text-[0.8125rem] text-soft" role="status">
                <i class="size-2 rounded-full" :class="{ 'bg-moving': link === 'connected', 'bg-idling': link === 'connecting', 'bg-lost': link === 'lost' }" aria-hidden="true"></i>
                <span x-text="{ connected: 'Direct', connecting: 'Connexion…', lost: 'Direct coupé' }[link]"></span>
            </p>
        </div>
        <p x-cloak x-show="link === 'lost'" class="border-b border-line bg-lost-soft px-4 py-2 text-sm">Le direct est coupé. Les positions sont relues toutes les quinze secondes.</p>

        {{-- La flotte --}}
        <div role="tabpanel" id="panel-fleet" aria-labelledby="tab-fleet" x-show="tab === 'fleet' && !chosen" class="flex min-h-0 flex-1 flex-col">
            <div class="space-y-2.5 border-b border-line px-4 py-3">
                <input x-model="query" type="search" aria-label="Chercher un véhicule" placeholder="Nom, plaque, chauffeur, quartier" class="h-10 w-full rounded-md border border-line-strong bg-surface px-3 text-base placeholder:text-soft sm:text-sm">
                <div class="flex flex-wrap gap-1.5" role="group" aria-label="Filtrer par état">
                    @foreach (['all' => 'Tous', 'moving' => 'Roulent', 'idling' => 'Au ralenti', 'stopped' => 'Arrêtés', 'silent' => 'Sans nouvelles'] as $key => $label)
                        <button type="button" x-on:click="only = '{{ $key }}'" :aria-pressed="only === '{{ $key }}'" @if ($key !== 'all') x-show="counts.{{ $key }} || only === '{{ $key }}'" @endif
                            class="inline-flex min-h-8 items-center gap-1.5 rounded-md border px-2 text-[0.8125rem]" :class="only === '{{ $key }}' ? 'border-petrol bg-petrol-soft font-medium' : 'border-line hover:border-line-strong'">
                            @if ($key !== 'all')<i class="sign sign-{{ $key }} scale-75" aria-hidden="true"></i>@endif{{ $label }} <span class="reading" x-text="counts.{{ $key }}"></span></button>
                    @endforeach
                </div>
            </div>
            <ul class="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                <template x-for="one in list" :key="one.id">
                    <li class="border-b border-line">
                        <button type="button" :id="'v-' + one.id" x-on:click="pick(one.id)" class="grid w-full grid-cols-[1.25rem_minmax(0,1fr)_auto] gap-x-2 px-4 py-2.5 text-start hover:bg-sunk">
                            <i class="sign mt-1" :class="'sign-' + sign(one)" aria-hidden="true"></i>
                            <span class="min-w-0">
                                <span class="flex items-baseline gap-2"><span class="truncate font-medium" x-text="one.name"></span><span class="reading shrink-0 text-xs text-soft" x-text="one.plate"></span></span>
                                <span class="block truncate text-[0.8125rem] text-soft" x-text="one.place ?? says(one)"></span>
                            </span>
                            <span class="text-end">
                                <span class="reading block" x-show="sign(one) === 'moving'"><span class="font-medium" x-text="one.speed"></span> <span class="text-xs text-soft">km/h</span></span>
                                <span class="block text-[0.8125rem] text-soft" x-show="sign(one) !== 'moving'" x-text="{ idling: 'Ralenti', stopped: 'Arrêté', silent: 'Muet', none: 'Jamais vu' }[sign(one)]"></span>
                                <span class="sr-only" x-text="says(one)"></span>
                            </span>
                            <span class="paper paper-thin col-span-2 col-start-2 mt-1.5 block h-3" aria-hidden="true">
                                <template x-for="(part, index) in bands[one.id] ?? []" :key="index"><i class="inset-y-0.5" :class="part[2] ? 'drive-open' : 'drive'" :style="`left:${part[0]}%;width:${part[1]}%`"></i></template>
                                <i class="now inset-y-0" :style="`left:${day}%`"></i>
                            </span>
                        </button>
                    </li>
                </template>
                <li x-show="!list.length && counts.all" class="px-4 py-10 text-center text-soft">Aucun véhicule ne correspond.<br><button type="button" class="mt-2 min-h-10 text-petrol underline underline-offset-4" x-on:click="query = ''; only = 'all'">Tout montrer</button></li>
                <li x-show="!counts.all" class="px-4 py-10 text-center text-soft">Aucun véhicule pour l’instant.
                    @can('manage-fleet')<br><a href="{{ route('vehicles') }}" wire:navigate class="mt-2 inline-block text-petrol underline underline-offset-4">Ajouter un véhicule</a>@endcan
                </li>
            </ul>
            <p class="border-t border-line px-4 py-2 text-xs text-soft">Chaque bande montre la journée, de 0 h à 24 h.</p>
        </div>

        {{-- Un véhicule --}}
        <template x-if="tab === 'fleet' && chosen">
            <div x-ref="detail" tabindex="-1" class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-5 outline-none" x-on:keydown.escape="leave()">
                <button type="button" x-on:click="leave()" class="-ms-1 inline-flex min-h-11 items-center gap-1 rounded-md px-1 text-sm text-soft hover:text-ink"><flux:icon.chevron-left class="size-4" /> Toute la flotte</button>
                <div class="flex items-start justify-between gap-3">
                    <div class="min-w-0"><h2 class="text-xl font-semibold" x-text="chosen.name"></h2><p class="reading text-soft" x-text="chosen.plate"></p></div>
                    <p class="reading shrink-0 text-end" x-show="sign(chosen) === 'moving'"><span class="text-3xl font-medium" x-text="chosen.speed"></span> <span class="text-soft">km/h</span></p>
                </div>
                <p class="mt-3 flex items-center gap-2"><i class="sign" :class="'sign-' + sign(chosen)" aria-hidden="true"></i><span x-text="says(chosen)"></span></p>
                <dl class="mt-4 divide-y divide-line border-y border-line text-sm">
                    <div class="grid grid-cols-[6.5rem_1fr] gap-2 py-2.5"><dt class="text-soft">Où</dt><dd x-text="chosen.place ?? (chosen.at ? 'Lieu en cours de recherche' : 'Inconnu')"></dd></div>
                    <div class="grid grid-cols-[6.5rem_1fr] gap-2 py-2.5"><dt class="text-soft">Chauffeur</dt><dd x-text="chosen.driver ?? 'Personne'"></dd></div>
                    <div class="grid grid-cols-[6.5rem_1fr] gap-2 py-2.5" x-show="chosen.seen"><dt class="text-soft">Position</dt><dd><span class="reading" x-text="time(chosen.seen)"></span>, <span x-text="ago(chosen.seen, now)"></span></dd></div>
                </dl>
                <p class="eyebrow mt-4 mb-1">Aujourd’hui</p>
                <div class="paper h-7" aria-hidden="true">
                    <template x-for="(part, index) in bands[chosen.id] ?? []" :key="index"><i class="inset-y-1" :class="part[2] ? 'drive-open' : 'drive'" :style="`left:${part[0]}%;width:${part[1]}%`"></i></template>
                    <i class="now inset-y-0" :style="`left:${day}%`"></i>
                </div>
                <p class="reading mt-1 flex justify-between text-xs text-soft" aria-hidden="true"><span>0 h</span><span>6 h</span><span>12 h</span><span>18 h</span><span>24 h</span></p>
                <div class="mt-4 flex flex-wrap gap-2">
                    <button type="button" x-show="chosen.at" x-on:click="follow = !follow; follow && pickAgain()" :aria-pressed="follow" class="inline-flex min-h-10 items-center gap-2 rounded-md bg-petrol px-3.5 text-sm font-medium text-on-petrol"><flux:icon.eye variant="micro" /> <span x-text="follow ? 'Ne plus suivre' : 'Suivre sur la carte'"></span></button>
                    <a :href="'{{ route('history') }}?vehicule=' + chosen.id" wire:navigate class="inline-flex min-h-10 items-center rounded-md border border-line-strong px-3.5 text-sm font-medium hover:bg-sunk">Rejouer la journée</a>
                    <a :href="'{{ route('vehicles') }}/' + chosen.id" wire:navigate class="inline-flex min-h-10 items-center rounded-md border border-line-strong px-3.5 text-sm font-medium hover:bg-sunk">Fiche</a>
                </div>
            </div>
        </template>

        {{-- Les alertes --}}
        <div role="tabpanel" id="panel-alerts" aria-labelledby="tab-alerts" x-cloak x-show="tab === 'alerts'" class="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <ul aria-live="polite">
                <template x-for="alert in alerts" :key="alert.id">
                    <li class="flex items-start gap-2 border-b border-line px-4 py-3" :class="alert.fresh && 'arrive'">
                        <button type="button" class="min-w-0 flex-1 text-start" x-on:click="tab = 'fleet'; pick(alert.vehicle.id)" x-bind:disabled="!vehicles[alert.vehicle.id]">
                            <span class="block font-medium" x-text="alert.title"></span>
                            <span class="block text-[0.8125rem] text-soft"><span x-text="alert.vehicle.name"></span>, <span class="reading" x-text="time(alert.at)"></span>, <span x-text="ago(alert.at, now)"></span></span>
                        </button>
                        @can('handle-alerts')<button type="button" x-on:click="acknowledge(alert.id)" class="min-h-9 shrink-0 rounded-md border border-line-strong px-2.5 text-[0.8125rem] font-medium hover:bg-sunk">Traiter</button>@endcan
                    </li>
                </template>
            </ul>
            <p x-show="!alerts.length" class="px-4 py-10 text-center text-soft">Rien à traiter.</p>
            <p class="px-4 py-3"><a href="{{ route('alerts') }}" wire:navigate class="text-sm text-petrol underline underline-offset-4">Toutes les alertes</a></p>
        </div>

        {{-- Au plus près --}}
        <div role="tabpanel" id="panel-near" aria-labelledby="tab-near" x-cloak x-show="tab === 'near'" class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4" x-on:place-picked="nearest($event.detail)" x-on:place-cleared="forget()">
            <x-place-search label="Quel véhicule peut y être le plus vite ?" />
            <p x-show="nearBusy" class="mt-4 text-soft" role="status">Calcul des trajets…</p>
            <p x-show="place && !nearBusy && near === null" class="mt-4 text-lost" role="alert">Les trajets n’ont pas pu être calculés. Réessayez dans un instant.</p>
            <p x-show="near && !near.length" class="mt-4 text-soft">Aucun véhicule en ligne ne peut y aller par la route.</p>
            <ol class="mt-4 border-t border-line" x-show="near?.length">
                <template x-for="(one, index) in near ?? []" :key="one.id">
                    <li class="border-b border-line"><button type="button" x-on:click="tab = 'fleet'; pick(one.id)" class="flex w-full items-center gap-3 py-2.5 text-start hover:bg-sunk">
                        <i class="sign" :class="'sign-' + sign(vehicles[one.id])" aria-hidden="true"></i>
                        <span class="min-w-0 flex-1"><span class="block truncate font-medium" x-text="vehicles[one.id].name"></span><span class="block text-[0.8125rem] text-soft" x-text="says(vehicles[one.id])"></span></span>
                        <span class="reading text-end"><span class="block font-medium" x-text="Math.max(1, Math.round(one.seconds / 60)) + ' min'"></span><span class="block text-xs text-soft" x-text="distance(one.meters)"></span></span>
                    </button></li>
                </template>
            </ol>
            <p x-show="near?.length" class="mt-3 text-[0.8125rem] text-soft">Temps par la route, sans le trafic. Les véhicules sans nouvelles ne sont pas comptés.</p>
        </div>
    </section>

    {{-- ── La carte ───────────────────────────────────────────── --}}
    <section class="relative order-1 min-h-0 lg:order-2" aria-label="Carte">
        <x-oam-map lang="fr" :center="$center" :zoom="$center ? 12 : null" label="Carte de la flotte. La même information est dans la liste." />
        <div class="absolute start-3 top-3 z-10 flex gap-2">
            <button type="button" x-on:click="showAll()" class="inline-flex min-h-10 items-center gap-2 rounded-md border border-line-strong bg-surface px-3 text-sm font-medium shadow-sm hover:bg-sunk"><flux:icon.arrows-pointing-out variant="micro" /> Toute la flotte</button>
        </div>
        <p x-cloak x-show="mapFailed" class="absolute inset-x-3 bottom-10 z-10 rounded-md border border-line-strong bg-surface px-3 py-2 text-sm">Une partie du fond de carte n’a pas pu être chargée. La liste reste à jour.</p>
    </section>
</div>
