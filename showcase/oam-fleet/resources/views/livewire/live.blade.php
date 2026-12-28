<div x-data="live(@js($data))" x-on:vehicle-clicked.window="tab = 'fleet'; pick($event.detail)" wire:ignore
    class="grid gap-4 lg:h-[calc(100dvh-4rem)] lg:grid-cols-[24rem_minmax(0,1fr)]">
    {{-- ── La colonne ─────────────────────────────────────────── --}}
    <section class="order-2 flex min-h-0 min-w-0 flex-col gap-4 lg:order-1" aria-label="Flotte">
        <div class="flex items-center justify-between gap-3">
            <flux:heading size="xl" level="1">En direct</flux:heading>
            <div role="status">
                <flux:badge size="sm" color="green" icon="signal" x-cloak x-show="link === 'connected'">Direct</flux:badge>
                <flux:badge size="sm" color="amber" icon="arrow-path" x-show="link === 'connecting'">Connexion…</flux:badge>
                <flux:badge size="sm" color="red" icon="signal-slash" x-cloak x-show="link === 'lost'">Direct coupé</flux:badge>
            </div>
        </div>
        <flux:radio.group variant="segmented" size="sm" x-model="tab" aria-label="Vue" class="shrink-0">
            <flux:radio value="fleet">Flotte</flux:radio>
            <flux:radio value="alerts"><span>Alertes <span x-text="alerts.length || ''"></span></span></flux:radio>
            <flux:radio value="near">Au plus près</flux:radio>
        </flux:radio.group>
        <flux:callout x-cloak x-show="link === 'lost'" variant="warning" icon="signal-slash">Le direct est coupé. Les positions sont relues toutes les quinze secondes.</flux:callout>
        <flux:callout x-cloak x-show="mapFailed" variant="warning" icon="map">Une partie du fond de carte n’a pas pu être chargée. La liste reste à jour.</flux:callout>

        {{-- La flotte --}}
        <div x-show="tab === 'fleet' && !chosen" class="flex min-h-0 flex-col gap-4">
            <flux:input x-model="query" type="search" icon="magnifying-glass" aria-label="Chercher un véhicule" placeholder="Nom, plaque, chauffeur, quartier" />
            <flux:radio.group variant="pills" x-model="only" aria-label="Filtrer par état" class="gap-2!">
                @foreach (['all' => 'Tous', 'moving' => 'Roulent', 'idling' => 'Au ralenti', 'stopped' => 'Arrêtés', 'silent' => 'Sans nouvelles'] as $key => $label)
                    <flux:radio value="{{ $key }}" x-show="{{ $key === 'all' ? 'true' : 'counts.'.$key.' || only === \''.$key.'\'' }}">{{ $label }} <span x-text="counts.{{ $key }}"></span></flux:radio>
                @endforeach
            </flux:radio.group>
            <flux:item.group x-show="list.length" class="min-h-0 overflow-y-auto overscroll-contain">
                <template x-for="one in list" :key="one.id">
                    <flux:item x-bind:id="'v-' + one.id" role="button" tabindex="0" class="cursor-pointer hover:bg-zinc-50 dark:hover:bg-white/5" x-on:click="pick(one.id)" x-on:keydown.enter="pick(one.id)" x-on:keydown.space.prevent="pick(one.id)">
                        <flux:item.heading><span x-text="one.name"></span> <flux:text inline size="sm" x-text="one.plate" /></flux:item.heading>
                        <flux:item.subheading class="truncate" x-text="one.place ?? says(one)" />
                        <flux:item.actions><x-live-sign of="one" /></flux:item.actions>
                    </flux:item>
                </template>
            </flux:item.group>
            <flux:card x-cloak x-show="!list.length && counts.all" class="text-center">
                <flux:text class="mb-3">Aucun véhicule ne correspond.</flux:text>
                <flux:button size="sm" x-on:click="query = ''; only = 'all'">Tout montrer</flux:button>
            </flux:card>
            <flux:card x-cloak x-show="!counts.all" class="text-center">
                <flux:heading>Aucun véhicule pour l’instant.</flux:heading>
                @can('manage-fleet')<flux:button size="sm" icon="plus" :href="route('vehicles')" wire:navigate class="mt-3">Ajouter un véhicule</flux:button>@endcan
            </flux:card>
        </div>

        {{-- Un véhicule --}}
        <template x-if="tab === 'fleet' && chosen">
            <div x-ref="detail" tabindex="-1" class="min-h-0 space-y-4 overflow-y-auto overscroll-contain outline-none" x-on:keydown.escape="leave()">
                <flux:button size="sm" variant="subtle" icon="chevron-left" x-on:click="leave()">Toute la flotte</flux:button>
                <div class="flex items-start justify-between gap-3">
                    <div class="min-w-0">
                        <flux:heading size="xl" level="2" x-text="chosen.name" />
                        <flux:text x-text="chosen.plate" />
                    </div>
                    <x-live-sign of="chosen" />
                </div>
                <flux:item.group>
                    <flux:item><flux:item.media><flux:icon.clock class="size-5 text-zinc-400" /></flux:item.media><flux:item.heading x-text="says(chosen)" /><flux:item.subheading x-text="chosen.seen ? `Position de ${time(chosen.seen)}, ${ago(chosen.seen, now)}` : 'État'" /></flux:item>
                    <flux:item><flux:item.media><flux:icon.map-pin class="size-5 text-zinc-400" /></flux:item.media><flux:item.heading x-text="chosen.place ?? (chosen.at ? 'Lieu en cours de recherche' : 'Inconnu')" /><flux:item.subheading>Où</flux:item.subheading></flux:item>
                    <flux:item><flux:item.media><flux:icon.identification class="size-5 text-zinc-400" /></flux:item.media><flux:item.heading x-text="chosen.driver ?? 'Personne'" /><flux:item.subheading>Chauffeur</flux:item.subheading></flux:item>
                    <flux:item><flux:item.media><flux:icon.calendar-days class="size-5 text-zinc-400" /></flux:item.media><flux:item.heading x-text="day(chosen.id)" /><flux:item.subheading>Aujourd’hui</flux:item.subheading></flux:item>
                </flux:item.group>
                <div class="flex flex-wrap gap-2">
                    <flux:button size="sm" variant="primary" icon="eye" x-show="chosen.at" x-on:click="follow = !follow; follow && pickAgain()" x-bind:aria-pressed="follow"><span x-text="follow ? 'Ne plus suivre' : 'Suivre sur la carte'"></span></flux:button>
                    <flux:button size="sm" as="a" x-bind:href="'{{ route('history') }}?vehicule=' + chosen.id" wire:navigate>Rejouer la journée</flux:button>
                    <flux:button size="sm" as="a" x-bind:href="'{{ route('vehicles') }}/' + chosen.id" wire:navigate>Fiche</flux:button>
                </div>
            </div>
        </template>

        {{-- Les alertes --}}
        <div x-cloak x-show="tab === 'alerts'" class="flex min-h-0 flex-col gap-4">
            <flux:item.group x-show="alerts.length" aria-live="polite" class="min-h-0 overflow-y-auto overscroll-contain">
                <template x-for="alert in alerts" :key="alert.id">
                    <flux:item>
                        <flux:item.heading><span x-text="alert.title"></span> <flux:badge size="sm" color="red" inset="top bottom" x-show="alert.fresh">Nouveau</flux:badge></flux:item.heading>
                        <flux:item.subheading x-text="`${alert.vehicle.name}, ${time(alert.at)}, ${ago(alert.at, now)}`" />
                        <flux:item.actions>
                            <flux:button size="sm" variant="ghost" icon="map-pin" x-show="vehicles[alert.vehicle.id]" x-on:click="tab = 'fleet'; pick(alert.vehicle.id)" x-bind:aria-label="`Voir ${alert.vehicle.name} sur la carte`" />
                            @can('handle-alerts')<flux:button size="sm" x-on:click="acknowledge(alert.id)">Traiter</flux:button>@endcan
                        </flux:item.actions>
                    </flux:item>
                </template>
            </flux:item.group>
            <flux:card x-show="!alerts.length"><flux:text class="text-center">Rien à traiter.</flux:text></flux:card>
            <flux:text><flux:link :href="route('alerts')" wire:navigate>Toutes les alertes</flux:link></flux:text>
        </div>

        {{-- Au plus près --}}
        <div x-cloak x-show="tab === 'near'" class="min-h-0 space-y-4 overflow-y-auto overscroll-contain p-0.5" x-on:place-picked="nearest($event.detail)" x-on:place-cleared="forget()">
            <x-place-search label="Quel véhicule peut y être le plus vite ?" />
            <flux:text x-show="nearBusy" role="status">Calcul des trajets…</flux:text>
            <flux:callout x-show="place && !nearBusy && near === null" role="alert" variant="danger" icon="exclamation-triangle">Les trajets n’ont pas pu être calculés. Réessayez dans un instant.</flux:callout>
            <flux:text x-show="near && !near.length">Aucun véhicule en ligne ne peut y aller par la route.</flux:text>
            <flux:item.group x-show="near?.length">
                <template x-for="one in near ?? []" :key="one.id">
                    <flux:item role="button" tabindex="0" class="cursor-pointer hover:bg-zinc-50 dark:hover:bg-white/5" x-on:click="tab = 'fleet'; pick(one.id)" x-on:keydown.enter="tab = 'fleet'; pick(one.id)" x-on:keydown.space.prevent="tab = 'fleet'; pick(one.id)">
                        <flux:item.heading x-text="vehicles[one.id].name" />
                        <flux:item.subheading x-text="says(vehicles[one.id])" />
                        <flux:item.actions><flux:badge color="blue" icon="clock"><span x-text="`${Math.max(1, Math.round(one.seconds / 60))} min, ${distance(one.meters)}`"></span></flux:badge></flux:item.actions>
                    </flux:item>
                </template>
            </flux:item.group>
            <flux:text size="sm" x-show="near?.length">Temps par la route, sans le trafic. Les véhicules sans nouvelles ne sont pas comptés.</flux:text>
        </div>
    </section>

    {{-- ── La carte ───────────────────────────────────────────── --}}
    <flux:card class="relative order-1 h-[42dvh] overflow-hidden p-0! lg:order-2 lg:h-full" role="region" aria-label="Carte">
        <x-oam-map lang="fr" :center="$center" :zoom="$center ? 12 : null" label="Carte de la flotte. La même information est dans la liste." />
        <flux:button size="sm" icon="arrows-pointing-out" class="absolute! start-3 top-3 z-10" x-on:click="showAll()">Toute la flotte</flux:button>
    </flux:card>
</div>
