@props(['label', 'placeholder' => 'Un lieu, un quartier', 'ask' => 'suggest'])
{{-- Le modèle « combobox » d'ARIA : le champ garde le focus, la liste suit. --}}
<div x-data="picker({ ask: '{{ $ask }}' })" x-on:click.outside="open = false" {{ $attributes->class('relative') }} x-id="['places']">
    <label class="mb-1.5 block text-sm font-medium" :for="$id('places')">{{ $label }}</label>
    <div class="relative">
        <flux:icon.magnifying-glass class="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-soft" />
        <input :id="$id('places')" x-model="words" x-on:input="search()" x-on:keydown.down.prevent="move(1)" x-on:keydown.up.prevent="move(-1)" x-on:keydown.enter.prevent="choose()" x-on:keydown.escape="open = false"
            type="text" role="combobox" autocomplete="off" aria-autocomplete="list" :aria-expanded="open" :aria-controls="$id('places') + '-list'" :aria-activedescendant="active >= 0 ? $id('places') + '-' + active : null"
            placeholder="{{ $placeholder }}" class="h-10 w-full rounded-md border border-line-strong bg-surface ps-9 pe-9 text-base placeholder:text-soft sm:text-sm">
        <button type="button" x-cloak x-show="words" x-on:click="clear()" class="absolute end-1 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-md text-soft hover:text-ink" aria-label="Effacer la recherche"><flux:icon.x-mark class="size-4" /></button>
    </div>
    <p class="mt-1 text-sm text-soft" x-cloak x-show="busy" role="status">Recherche…</p>
    <p class="mt-1 text-sm text-lost" x-cloak x-show="failed" role="alert">OpenAfricaMaps ne répond pas. Réessayez, ou touchez la carte.</p>
    <ul x-cloak x-show="open && !failed" :id="$id('places') + '-list'" role="listbox" class="absolute inset-x-0 z-20 mt-1 max-h-72 overflow-y-auto rounded-md border border-line-strong bg-surface py-1 shadow-lg">
        <template x-for="(place, index) in found" :key="index">
            <li :id="$id('places') + '-' + index" role="option" :aria-selected="index === active" x-on:click="choose(index)" x-on:mousemove="active = index" class="cursor-pointer px-3 py-2" :class="index === active && 'bg-petrol-soft'">
                <span class="block font-medium" x-text="place.name"></span><span class="block text-sm text-soft" x-text="place.detail"></span>
            </li>
        </template>
        <li x-show="!found.length" class="px-3 py-2 text-soft">Aucun résultat. Essayez un autre nom.</li>
    </ul>
</div>
