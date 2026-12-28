@props(['label', 'placeholder' => 'Un lieu, un quartier', 'ask' => 'suggest'])
{{-- Le modèle « combobox » d'ARIA : le champ garde le focus, la liste suit. --}}
<div x-data="picker({ ask: '{{ $ask }}' })" x-on:click.outside="open = false" x-id="['places']" {{ $attributes->class('space-y-2') }}>
    <flux:input :$label :$placeholder icon="magnifying-glass" clearable autocomplete="off" role="combobox" aria-autocomplete="list"
        x-model="words" x-on:input="search()" x-on:keydown.down.prevent="move(1)" x-on:keydown.up.prevent="move(-1)" x-on:keydown.enter.prevent="choose()" x-on:keydown.escape="open = false"
        x-bind:aria-expanded="open" x-bind:aria-controls="$id('places')" x-bind:aria-activedescendant="active >= 0 ? $id('places') + '-' + active : null" />
    <flux:text x-cloak x-show="busy" role="status">Recherche…</flux:text>
    <flux:callout x-cloak x-show="failed" role="alert" variant="danger" icon="exclamation-triangle">OpenAfricaMaps ne répond pas. Réessayez, ou touchez la carte.</flux:callout>
    <flux:item.group x-cloak x-show="open && !failed && found.length" x-bind:id="$id('places')" role="listbox" aria-label="Lieux trouvés" class="max-h-72 overflow-y-auto">
        <template x-for="(place, index) in found" :key="index">
            <flux:item x-bind:id="$id('places') + '-' + index" role="option" x-bind:aria-selected="index === active" x-on:click="choose(index)" x-on:mousemove="active = index" class="cursor-pointer" x-bind:class="index === active && 'bg-zinc-100 dark:bg-white/10'">
                <flux:item.media><flux:icon.map-pin variant="mini" class="text-zinc-400" /></flux:item.media>
                <flux:item.heading x-text="place.name" />
                <flux:item.subheading x-text="place.detail" />
            </flux:item>
        </template>
    </flux:item.group>
    <flux:text x-cloak x-show="open && !failed && !found.length">Aucun résultat. Essayez un autre nom.</flux:text>
</div>
