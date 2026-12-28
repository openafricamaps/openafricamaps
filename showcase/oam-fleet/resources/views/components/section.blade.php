@props(['title', 'href' => null, 'link' => null])
{{-- Un titre, un lien au bout, et ce qu'il annonce. --}}
<section {{ $attributes }}>
    <div class="mb-3 flex items-center justify-between gap-3">
        <flux:heading size="lg" level="2">{{ $title }}</flux:heading>
        @if ($href)<flux:link :$href wire:navigate class="text-sm">{{ $link }}</flux:link>@endif
    </div>
    {{ $slot }}
</section>
