<div x-data="zones(@js(['zones' => $shapes]))" wire:ignore.self class="grid gap-4 lg:h-[calc(100dvh-4rem)] lg:grid-cols-[24rem_minmax(0,1fr)]">
    <section class="order-2 flex min-h-0 min-w-0 flex-col gap-4 lg:order-1" aria-label="Zones">
        <div x-show="!editing" class="flex min-h-0 flex-col gap-4">
            <div class="flex items-center justify-between gap-3">
                <flux:heading size="xl" level="1">Zones</flux:heading>
                @can('manage-zones')<flux:button variant="primary" size="sm" icon="plus" x-on:click="$wire.start().then(() => begin())">Dessiner une zone</flux:button>@endcan
            </div>
            @if ($zones->isEmpty())
                <flux:card><x-empty icon="square-3-stack-3d" title="Aucune zone">Une zone prévient quand un véhicule entre ou sort : un dépôt, un chantier, un quartier.</x-empty></flux:card>
            @else
                <flux:item.group class="min-h-0 overflow-y-auto">
                    @foreach ($zones as $zone)
                        <flux:item wire:key="{{ $zone->id }}">
                            {{-- La même couleur que sur la carte. --}}
                            <flux:item.media><flux:icon.stop variant="solid" class="size-5" style="color: {{ \App\Fleet\Map\ZoneShape::COLORS[$zone->color][0] ?? '' }}" /></flux:item.media>
                            <flux:item.heading><flux:link as="button" variant="ghost" :accent="false" x-on:click="show('{{ $zone->id }}')">{{ $zone->name }}</flux:link> @if ($zone->is_demo)<x-demo />@endif</flux:item.heading>
                            <flux:item.subheading>{{ match (true) { $zone->alert_on_enter && $zone->alert_on_exit => 'Alerte à l’entrée et à la sortie', $zone->alert_on_enter => 'Alerte à l’entrée', $zone->alert_on_exit => 'Alerte à la sortie', default => 'Aucune alerte' } }}, {{ $zone->vehicles_count === 0 ? 'toute la flotte' : $zone->vehicles_count.' véhicule'.($zone->vehicles_count > 1 ? 's' : '') }}</flux:item.subheading>
                            <flux:item.actions>
                                <flux:badge size="sm" :color="($inside[$zone->id] ?? 0) > 0 ? 'green' : 'zinc'" icon="truck">{{ $inside[$zone->id] ?? 0 }}<span class="sr-only"> dedans maintenant</span></flux:badge>
                                @can('manage-zones')
                                    <flux:dropdown align="end">
                                        <flux:button size="sm" variant="ghost" icon="ellipsis-horizontal" aria-label="Actions sur {{ $zone->name }}" />
                                        <flux:menu>
                                            <flux:menu.item icon="pencil" wire:click="edit('{{ $zone->id }}')">Modifier</flux:menu.item>
                                            <flux:menu.item icon="trash" variant="danger" wire:click="delete('{{ $zone->id }}')" wire:confirm="Supprimer la zone « {{ $zone->name }} » ? Ses alertes passées restent.">Supprimer</flux:menu.item>
                                        </flux:menu>
                                    </flux:dropdown>
                                @endcan
                            </flux:item.actions>
                        </flux:item>
                    @endforeach
                </flux:item.group>
                <flux:text size="sm">Le nombre dit combien de véhicules sont dedans maintenant.</flux:text>
            @endif
        </div>

        <flux:card x-cloak x-show="editing" class="min-h-0 overflow-y-auto">
            <form x-on:submit.prevent="save()" class="space-y-6">
                <flux:heading size="lg" level="2">{{ $zoneId ? 'Modifier la zone' : 'Nouvelle zone' }}</flux:heading>
                <div class="space-y-4" wire:ignore>
                    <flux:radio.group variant="buttons" label="Forme" x-model="way" x-on:change="choose($el.value)" class="grid! grid-cols-2">
                        <flux:radio value="circle">Un cercle</flux:radio>
                        <flux:radio value="polygon">Un contour</flux:radio>
                        <flux:radio value="quarter">Un quartier</flux:radio>
                        <flux:radio value="reach">Un temps de trajet</flux:radio>
                    </flux:radio.group>
                    <flux:text role="status" x-text="busy ? 'Calcul en cours…' : help" />
                    <flux:callout x-cloak x-show="problem" role="alert" variant="danger" icon="exclamation-triangle"><span x-text="problem"></span></flux:callout>
                    <div x-show="way === 'circle'"><flux:input type="number" min="50" max="50000" step="50" inputmode="numeric" label="Rayon, en mètres" x-model.number="radius" /></div>
                    <div x-show="way === 'quarter'" x-on:place-picked="quarter($event.detail)"><x-place-search label="Quartier ou localité" ask="quarters" placeholder="Missira, Hippodrome" /></div>
                    <div x-show="way === 'reach'"><flux:select label="Temps en voiture" x-model="minutes" x-on:change="reach()">@foreach (range(5, 45, 5) as $minutes)<flux:select.option value="{{ $minutes }}">{{ $minutes }} min</flux:select.option>@endforeach</flux:select></div>
                    <div class="flex flex-wrap gap-2">
                        <flux:button size="sm" x-show="['circle', 'polygon', 'reach'].includes(way)" x-on:click="useCenter()">Prendre le milieu de la carte</flux:button>
                        <flux:button size="sm" x-show="way === 'polygon' && points.length" x-on:click="undo()">Retirer le dernier coin</flux:button>
                    </div>
                </div>
                <flux:error name="shape" />
                <flux:input wire:model="name" label="Nom" placeholder="Dépôt de Sotuba" required />
                <flux:radio.group variant="buttons" wire:model="color" label="Couleur">
                    @foreach (\App\Fleet\Map\ZoneShape::COLORS as $key => [$hex, $label])<flux:radio size="sm" value="{{ $key }}" icon="stop" icon:style="color: {{ $hex }}">{{ $label }}</flux:radio>@endforeach
                </flux:radio.group>
                <flux:fieldset legend="Prévenir quand un véhicule"><flux:checkbox wire:model="alert_on_enter" label="entre dans la zone" /><flux:checkbox wire:model="alert_on_exit" label="sort de la zone" /></flux:fieldset>
                <flux:checkbox.group wire:model="vehicleIds" label="Véhicules concernés" description="Sans choix, toute la flotte.">
                    @foreach ($vehicles as $vehicle)<flux:checkbox value="{{ $vehicle->id }}" label="{{ $vehicle->name }}" />@endforeach
                </flux:checkbox.group>
                <div class="flex justify-end gap-2"><flux:button variant="ghost" x-on:click="cancel()">Annuler</flux:button><flux:button type="submit" variant="primary">Enregistrer la zone</flux:button></div>
            </form>
        </flux:card>
        <flux:callout x-cloak x-show="mapFailed" variant="warning" icon="map">Une partie du fond de carte n’a pas pu être chargée.</flux:callout>
    </section>
    <flux:card class="order-1 h-[42dvh] overflow-hidden p-0! lg:order-2 lg:h-full" role="region" aria-label="Carte" wire:ignore>
        <x-oam-map lang="fr" :center="$center" :zoom="$center ? 12 : null" label="Carte des zones. Les zones sont aussi dans la liste." />
    </flux:card>
</div>
