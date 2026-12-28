@props(['presence'])
<flux:badge size="sm" :color="$presence->color()" :icon="$presence->icon()" inset="top bottom">{{ $presence->label() }}</flux:badge>
