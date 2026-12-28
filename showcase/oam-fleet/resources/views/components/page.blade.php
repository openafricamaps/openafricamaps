@props(['title', 'lead' => null, 'back' => null, 'backLabel' => null])
<div {{ $attributes->class('mx-auto w-full max-w-7xl') }}>
    @if ($back)
        <flux:breadcrumbs class="mb-3">
            <flux:breadcrumbs.item :href="$back" wire:navigate>{{ $backLabel }}</flux:breadcrumbs.item>
            <flux:breadcrumbs.item>{{ $title }}</flux:breadcrumbs.item>
        </flux:breadcrumbs>
    @endif
    <div class="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div class="min-w-0">
            <flux:heading size="xl" level="1">{{ $title }}</flux:heading>
            @if ($lead)<flux:text class="mt-1">{{ $lead }}</flux:text>@endif
            @isset($meta)<div class="mt-2 flex flex-wrap items-center gap-2">{{ $meta }}</div>@endisset
        </div>
        @isset($actions)<div class="flex flex-wrap items-center gap-2">{{ $actions }}</div>@endisset
    </div>
    {{ $slot }}
</div>
