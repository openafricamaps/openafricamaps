@props(['of'])
{{-- Le même état que <x-sign>, pour ce qui change en direct : `of` est une expression Alpine. --}}
@foreach (\App\Fleet\Map\Presence::cases() as $case)
    <template x-if="sign({{ $of }}) === '{{ $case->value }}'"><flux:badge size="sm" :color="$case->color()" :icon="$case->icon()" inset="top bottom">@if ($case === \App\Fleet\Map\Presence::Moving)<span x-text="{{ $of }}.speed + ' km/h'"></span>@else{{ $case->label() }}@endif</flux:badge></template>
@endforeach
