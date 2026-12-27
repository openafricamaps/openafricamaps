@props(['title', 'lead' => null, 'back' => null, 'backLabel' => null])
<div {{ $attributes->class('mx-auto w-full max-w-7xl px-4 py-5 sm:px-6 lg:px-8 lg:py-7') }}>
    @if ($back)
        <a href="{{ $back }}" wire:navigate class="-ms-1 mb-2 inline-flex min-h-8 items-center gap-1 rounded-md px-1 text-sm text-soft hover:text-ink"><flux:icon.chevron-left class="size-4" /> {{ $backLabel }}</a>
    @endif
    <header class="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div class="min-w-0">
            <h1 class="text-2xl font-semibold text-balance">{{ $title }}</h1>
            @if ($lead)<p class="mt-0.5 text-soft">{{ $lead }}</p>@endif
        </div>
        @isset($actions)<div class="flex flex-wrap items-center gap-2">{{ $actions }}</div>@endisset
    </header>
    {{ $slot }}
</div>
