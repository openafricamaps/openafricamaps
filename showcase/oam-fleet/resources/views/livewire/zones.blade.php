<div x-data="zones(@js(['zones' => $shapes]))" wire:ignore.self class="grid min-h-[calc(100dvh-3.5rem)] grid-rows-[46dvh_auto] lg:h-dvh lg:grid-cols-[23.5rem_minmax(0,1fr)] lg:grid-rows-1">
    <section class="order-2 flex min-h-0 flex-col border-line bg-surface max-lg:border-t lg:order-1 lg:border-e" aria-label="Zones">
        <div x-show="!editing" class="flex min-h-0 flex-1 flex-col">
            <header class="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
                <h1 class="text-xl font-semibold">Zones</h1>
                @can('manage-zones')<flux:button variant="primary" size="sm" icon="plus" x-on:click="$wire.start().then(() => begin())">Dessiner une zone</flux:button>@endcan
            </header>
            <ul class="min-h-0 flex-1 overflow-y-auto">
                @forelse ($zones as $zone)
                    <li class="border-b border-line px-4 py-3" wire:key="{{ $zone->id }}">
                        <div class="flex items-start gap-3">
                            <i class="mt-1.5 size-3 shrink-0 rounded-[2px]" style="background:{{ \App\Fleet\Map\ZoneShape::COLORS[$zone->color][0] ?? '' }}" aria-hidden="true"></i>
                            <div class="min-w-0 flex-1">
                                <button type="button" class="text-start font-medium underline-offset-4 hover:underline" x-on:click="show('{{ $zone->id }}')">{{ $zone->name }}</button> @if ($zone->is_demo)<x-demo />@endif
                                <p class="text-[0.8125rem] text-soft">{{ match (true) { $zone->alert_on_enter && $zone->alert_on_exit => 'Alerte à l’entrée et à la sortie', $zone->alert_on_enter => 'Alerte à l’entrée', $zone->alert_on_exit => 'Alerte à la sortie', default => 'Aucune alerte' } }}, {{ $zone->vehicles_count === 0 ? 'toute la flotte' : $zone->vehicles_count.' véhicule'.($zone->vehicles_count > 1 ? 's' : '') }}</p>
                                <p class="text-[0.8125rem]"><span class="reading">{{ $inside[$zone->id] ?? 0 }}</span> dedans maintenant</p>
                            </div>
                            @can('manage-zones')
                                <flux:dropdown align="end"><flux:button size="sm" variant="ghost" icon="ellipsis-horizontal" aria-label="Actions sur {{ $zone->name }}" />
                                    <flux:menu><flux:menu.item icon="pencil" wire:click="edit('{{ $zone->id }}')">Modifier</flux:menu.item><flux:menu.item icon="trash" variant="danger" wire:click="delete('{{ $zone->id }}')" wire:confirm="Supprimer la zone « {{ $zone->name }} » ? Ses alertes passées restent.">Supprimer</flux:menu.item></flux:menu>
                                </flux:dropdown>
                            @endcan
                        </div>
                    </li>
                @empty
                    <li><x-empty title="Aucune zone">Une zone prévient quand un véhicule entre ou sort : un dépôt, un chantier, un quartier.</x-empty></li>
                @endforelse
            </ul>
        </div>

        <form x-cloak x-show="editing" x-on:submit.prevent="save()" class="flex min-h-0 flex-1 flex-col">
            <header class="border-b border-line px-4 py-3"><h2 class="text-xl font-semibold">{{ $zoneId ? 'Modifier la zone' : 'Nouvelle zone' }}</h2></header>
            <div class="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-4">
                <fieldset>
                    <legend class="mb-1.5 text-sm font-medium">Forme</legend>
                    <div class="grid grid-cols-2 gap-1.5">
                        @foreach (['circle' => 'Un cercle', 'polygon' => 'Un contour', 'quarter' => 'Un quartier', 'reach' => 'Un temps de trajet'] as $key => $label)
                            <button type="button" x-on:click="choose('{{ $key }}')" :aria-pressed="way === '{{ $key }}'" class="min-h-10 rounded-md border px-3 text-start text-sm" :class="way === '{{ $key }}' ? 'border-petrol bg-petrol-soft font-medium' : 'border-line-strong hover:bg-sunk'">{{ $label }}</button>
                        @endforeach
                    </div>
                    <p class="mt-2 text-sm text-soft" role="status" x-text="busy ? 'Calcul en cours…' : help"></p>
                    <p x-show="problem" x-text="problem" class="mt-1 text-sm text-lost" role="alert"></p>
                    @error('shape')<p class="mt-1 text-sm text-lost" role="alert">{{ $message }}</p>@enderror
                    <div class="mt-3 space-y-3" wire:ignore>
                        <div x-show="way === 'circle'"><label class="flex justify-between text-sm font-medium" for="radius"><span>Rayon</span><span class="reading"><span x-text="radius"></span> m</span></label><input id="radius" type="range" min="50" max="3000" step="50" x-model.number="radius" class="h-8 w-full accent-petrol"></div>
                        <div x-show="way === 'quarter'" x-on:place-picked="quarter($event.detail)"><x-place-search label="Quartier ou localité" ask="quarters" placeholder="Missira, Hippodrome" /></div>
                        <div x-show="way === 'reach'"><label class="flex justify-between text-sm font-medium" for="minutes"><span>Temps en voiture</span><span class="reading"><span x-text="minutes"></span> min</span></label><input id="minutes" type="range" min="5" max="45" step="5" x-model.number="minutes" x-on:change="reach()" class="h-8 w-full accent-petrol"></div>
                        <div class="flex flex-wrap gap-2">
                            <button type="button" x-show="['circle', 'polygon', 'reach'].includes(way)" x-on:click="useCenter()" class="min-h-9 rounded-md border border-line-strong px-3 text-sm hover:bg-sunk">Prendre le milieu de la carte</button>
                            <button type="button" x-show="way === 'polygon' && points.length" x-on:click="undo()" class="min-h-9 rounded-md border border-line-strong px-3 text-sm hover:bg-sunk">Retirer le dernier coin</button>
                        </div>
                    </div>
                </fieldset>
                <flux:input wire:model="name" label="Nom" placeholder="Dépôt de Sotuba" required />
                <fieldset>
                    <legend class="mb-1.5 text-sm font-medium">Couleur</legend>
                    <div class="flex flex-wrap gap-1.5">
                        @foreach (\App\Fleet\Map\ZoneShape::COLORS as $key => [$hex, $label])
                            <label class="relative grid size-10 cursor-pointer place-items-center rounded-md border border-line has-checked:border-ink has-checked:ring-1 has-checked:ring-ink has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-petrol"><input type="radio" wire:model="color" name="color" value="{{ $key }}" class="absolute inset-0 cursor-pointer opacity-0"><i class="size-5 rounded-[2px]" style="background:{{ $hex }}" aria-hidden="true"></i><span class="sr-only">{{ $label }}</span></label>
                        @endforeach
                    </div>
                </fieldset>
                <fieldset class="space-y-2"><legend class="mb-1.5 text-sm font-medium">Prévenir quand un véhicule</legend><flux:checkbox wire:model="alert_on_enter" label="entre dans la zone" /><flux:checkbox wire:model="alert_on_exit" label="sort de la zone" /></fieldset>
                <fieldset>
                    <legend class="text-sm font-medium">Véhicules concernés</legend>
                    <p class="mb-2 text-sm text-soft">Sans choix, toute la flotte.</p>
                    <div class="max-h-52 space-y-2 overflow-y-auto rounded-md border border-line p-3">@foreach ($vehicles as $vehicle)<flux:checkbox wire:model="vehicleIds" value="{{ $vehicle->id }}" label="{{ $vehicle->name }}" />@endforeach</div>
                </fieldset>
            </div>
            <footer class="flex justify-end gap-2 border-t border-line px-4 py-3"><flux:button variant="ghost" x-on:click="cancel()">Annuler</flux:button><flux:button type="submit" variant="primary" wire:loading.attr="disabled" wire:target="save">Enregistrer la zone</flux:button></footer>
        </form>
    </section>
    <section class="relative order-1 min-h-0 lg:order-2" aria-label="Carte" wire:ignore>
        <x-oam-map lang="fr" :center="$center" :zoom="$center ? 12 : null" label="Carte des zones. Les zones sont aussi dans la liste." />
        <p x-cloak x-show="mapFailed" class="absolute inset-x-3 bottom-10 z-10 rounded-md border border-line-strong bg-surface px-3 py-2 text-sm">Une partie du fond de carte n’a pas pu être chargée.</p>
    </section>
</div>
