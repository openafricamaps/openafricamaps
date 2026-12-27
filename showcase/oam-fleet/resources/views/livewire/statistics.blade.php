@php
    use App\Support\Say;
    $top = max(1, ...array_column($daily, 'meters'));
    // Des lignes rondes, tous les 1, 2 ou 5 fois une puissance de dix : de deux à cinq lignes.
    $power = 10 ** floor(log10($top / 1000));
    $step = collect([0.2, 0.5, 1, 2, 5])->map(fn ($part) => $part * $power * 1000)->first(fn ($value) => $top / $value <= 5);
    $lines = (int) ceil($top / $step);
    $ceiling = $lines * $step;
    $marks = count($daily) > 7 ? range(0, count($daily) - 1, (int) ceil((count($daily) - 1) / 6)) : array_keys($daily);
    $best = collect($daily)->sortByDesc('meters')->first();
    $compare = fn (int $now, int $before): string => match (true) { $before === 0 => 'pas de comparaison', $now === $before => 'comme avant', default => ($now > $before ? '+' : '−').Say::number(abs($now - $before) / $before * 100).' % sur les '.count($daily).' jours d’avant' };
    $farthest = max(1, $vehicles->max('meters'));
@endphp
<x-page title="Statistiques" :lead="'Du '.$from->locale('fr')->isoFormat('D MMMM').' à aujourd’hui.'">
    <x-slot:actions>
        <flux:select wire:model.live="days" aria-label="Période" class="w-40!">@foreach (\App\Fleet\Statistics::PERIODS as $period)<flux:select.option value="{{ $period }}">{{ $period }} jours</flux:select.option>@endforeach</flux:select>
        <flux:button icon="arrow-down-tray" :href="route('statistics.export', ['jours' => $days])">Exporter en CSV</flux:button>
    </x-slot:actions>
    <dl class="mb-5 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line lg:grid-cols-4" wire:loading.class="opacity-60">
        @foreach ([
            ['Distance', Say::distance($now['meters']), $compare($now['meters'], $before['meters'])],
            ['Conduite', Say::hours($now['moving']), $compare($now['moving'], $before['moving'])],
            ['Trajets', Say::number($now['trips']), $now['active'].' véhicule'.($now['active'] > 1 ? 's ont' : ' a').' roulé'],
            ['Excès de vitesse', Say::number($now['speeding']), $compare($now['speeding'], $before['speeding'])],
        ] as [$label, $value, $note])<div class="bg-surface px-4 py-3.5"><dt class="text-sm text-soft">{{ $label }}</dt><dd class="mt-0.5 text-2xl font-semibold">{{ $value }}</dd><dd class="text-[0.8125rem] text-soft">{{ $note }}</dd></div>@endforeach
    </dl>

    <section class="sheet mb-5 px-4 py-4 sm:px-5" aria-labelledby="daily" x-data="{ tip: null }">
        <h2 id="daily" class="font-semibold">Kilomètres par jour</h2>
        <p class="text-sm text-soft">@if ($best['meters'] > 0)Le plus long : {{ $best['day']->locale('fr')->isoFormat('dddd D MMMM') }}, {{ Say::distance($best['meters']) }}.@else Aucun trajet sur la période.@endif</p>
        <div class="mt-4 grid grid-cols-[3.25rem_minmax(0,1fr)]">
            <div class="reading relative h-52 text-xs text-soft" aria-hidden="true">@foreach (range(0, $lines) as $line)<span class="absolute end-2 -translate-y-1/2 whitespace-nowrap" style="top:{{ round(100 - $line / $lines * 100, 2) }}%">{{ Say::number($line * $step / 1000, $step < 1000 ? 1 : 0) }}</span>@endforeach</div>
            <div class="relative h-52" x-on:mouseleave="tip = null">
                @foreach (range(0, $lines) as $line)<i class="absolute inset-x-0 border-t {{ $line === 0 ? 'border-line-strong' : 'border-line' }}" style="top:{{ round(100 - $line / $lines * 100, 2) }}%" aria-hidden="true"></i>@endforeach
                <ol class="absolute inset-0 flex items-end">
                    @foreach ($daily as $index => $one)
                        <li class="group relative flex h-full flex-1 items-end justify-center" x-on:mouseenter="tip = {{ $index }}">
                            <span class="sr-only">{{ $one['day']->locale('fr')->isoFormat('D MMMM') }} : {{ Say::distance($one['meters']) }}</span>
                            <i aria-hidden="true" class="block w-full max-w-6 rounded-t-[4px] bg-petrol {{ $loop->last ? 'opacity-60' : '' }}" style="margin-inline:1px;height:{{ round($one['meters'] / $ceiling * 100, 2) }}%"></i>
                            <span x-cloak x-show="tip === {{ $index }}" class="pointer-events-none absolute bottom-full z-10 mb-1 rounded-md border border-line-strong bg-surface px-2.5 py-1.5 text-sm whitespace-nowrap shadow-md {{ $index < 3 ? 'start-0' : ($index > count($daily) - 4 ? 'end-0' : '') }}" aria-hidden="true"><b class="reading font-medium">{{ Say::distance($one['meters']) }}</b> <span class="text-soft">{{ $one['day']->locale('fr')->isoFormat('ddd D MMM') }}{{ $loop->last ? ', en cours' : '' }}</span></span>
                        </li>
                    @endforeach
                </ol>
            </div>
            <span></span>
            <p class="reading relative mt-1.5 h-4 text-xs text-soft" aria-hidden="true">@foreach ($marks as $index)<span class="absolute -translate-x-1/2 whitespace-nowrap " style="left:{{ round(($index + 0.5) / count($daily) * 100, 2) }}%">{{ $daily[$index]['day']->locale('fr')->isoFormat($loop->first || $daily[$index]['day']->day === 1 ? 'D MMM' : 'D') }}</span>@endforeach</p>
        </div>
    </section>

    <section class="sheet overflow-x-auto" aria-labelledby="by-vehicle">
        <h2 id="by-vehicle" class="px-4 pt-4 pb-1 font-semibold sm:px-5">Par véhicule</h2>
        @if ($vehicles->isEmpty())<x-empty title="Aucun véhicule">Les chiffres viennent des trajets de vos véhicules.</x-empty>
        @else
            <table class="grid-table">
                <thead><tr><th>Véhicule</th><th class="w-[30%]">Distance</th><th class="text-end!">Trajets</th><th class="hidden text-end! md:table-cell">Jours</th><th class="hidden text-end! sm:table-cell">Conduite</th><th class="hidden text-end! lg:table-cell">Pauses</th><th class="text-end!">Vitesse max</th><th class="hidden text-end! sm:table-cell">Excès</th></tr></thead>
                <tbody>@foreach ($vehicles as $row)
                    <tr wire:key="{{ $row->vehicle->id }}"><td><a href="{{ route('vehicles.show', $row->vehicle) }}" wire:navigate class="font-medium underline-offset-4 hover:underline">{{ $row->vehicle->name }}</a><span class="block text-soft">{{ $row->vehicle->assignment?->driver->name ?? 'Sans chauffeur' }}</span></td>
                        <td><span class="reading">{{ $row->meters ? Say::distance($row->meters) : '–' }}</span><i class="mt-1 block h-1.5 rounded-e-[3px] bg-petrol" style="width:{{ round($row->meters / $farthest * 100, 1) }}%" aria-hidden="true"></i></td>
                        <td class="reading text-end">{{ $row->trips ?: '–' }}</td><td class="reading hidden text-end md:table-cell">{{ $row->days ?: '–' }}</td><td class="reading hidden text-end sm:table-cell">{{ $row->moving ? Say::hours($row->moving) : '–' }}</td><td class="reading hidden text-end lg:table-cell">{{ $row->paused ? Say::hours($row->paused) : '–' }}</td><td class="reading text-end">{{ $row->fastest ?: '–' }}</td><td class="reading hidden text-end sm:table-cell">{{ $row->speeding ?: '–' }}</td></tr>@endforeach
                </tbody>
            </table>
        @endif
    </section>
</x-page>
