@props(['severity'])
<flux:badge size="sm" :color="$severity->color()" :icon="$severity->icon()" inset="top bottom">{{ $severity->label() }}</flux:badge>
