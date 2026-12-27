@props(['band' => [], 'now' => null])
@php($share = array_sum(array_column($band, 1)))
<div {{ $attributes->class('paper paper-thin h-4') }} role="img" aria-label="{{ $band === [] ? 'Aucun trajet' : count($band).' trajet'.(count($band) > 1 ? 's' : '').', '.\App\Support\Say::duration((int) ($share * 864)).' en route' }}">
    @foreach ($band as [$from, $wide, $open])<i class="{{ $open ? 'drive-open' : 'drive' }} inset-y-0.5" style="left:{{ $from }}%;width:{{ $wide }}%"></i>@endforeach
    @if ($now !== null)<i class="now inset-y-0" style="left:{{ $now }}%"></i>@endif
</div>
