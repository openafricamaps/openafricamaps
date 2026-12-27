@props(['title', 'icon' => null])
<div {{ $attributes->class('px-6 py-12 text-center') }}>
    <div class="paper mx-auto mb-5 h-6 max-w-64" aria-hidden="true"></div>
    <p class="font-medium">{{ $title }}</p>
    <div class="mx-auto mt-1 max-w-[46ch] text-soft">{{ $slot }}</div>
</div>
