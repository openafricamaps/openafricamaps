@props(['title', 'icon' => 'inbox'])
<div {{ $attributes->class('flex flex-col items-center px-6 py-10 text-center') }}>
    <flux:icon :icon="$icon" class="mb-3 size-8 text-zinc-400" />
    <flux:heading>{{ $title }}</flux:heading>
    <flux:text class="mt-1 max-w-md">{{ $slot }}</flux:text>
</div>
