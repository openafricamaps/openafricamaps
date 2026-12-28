@php
    use App\Support\Say;
    $best = collect($daily)->sortByDesc('meters')->first();
    $compare = fn (int $now, int $before): string => match (true) { $before === 0 => 'pas de comparaison', $now === $before => 'comme avant', default => ($now > $before ? '+' : '−').Say::number(abs($now - $before) / $before * 100).' % sur les '.count($daily).' jours d’avant' };
    $farthest = max(1, $vehicles->max('meters'));
@endphp
<x-page title="Statistiques" :lead="'Du '.$from->locale('fr')->isoFormat('D MMMM').' à aujourd’hui.'">
    <x-slot:actions>
        <flux:select wire:model.live="days" aria-label="Période" class="w-40!">@foreach (\App\Fleet\Statistics::PERIODS as $period)<flux:select.option value="{{ $period }}">{{ $period }} jours</flux:select.option>@endforeach</flux:select>
        <flux:button icon="arrow-down-tray" :href="route('statistics.export', ['jours' => $days])">Exporter en CSV</flux:button>
    </x-slot:actions>
    <div class="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4" wire:loading.class="opacity-60">
        @foreach ([
            ['Distance', Say::distance($now['meters']), $compare($now['meters'], $before['meters'])],
            ['Conduite', Say::hours($now['moving']), $compare($now['moving'], $before['moving'])],
            ['Trajets', Say::number($now['trips']), $now['active'].' véhicule'.($now['active'] > 1 ? 's ont' : ' a').' roulé'],
            ['Excès de vitesse', Say::number($now['speeding']), $compare($now['speeding'], $before['speeding'])],
        ] as [$label, $value, $note])
            <flux:card size="sm">
                <flux:text>{{ $label }}</flux:text>
                <flux:heading size="xl" class="mt-1">{{ $value }}</flux:heading>
                <flux:text size="sm" class="mt-1">{{ $note }}</flux:text>
            </flux:card>
        @endforeach
    </div>

    <flux:card class="mb-6">
        <flux:heading size="lg" level="2">Kilomètres par jour</flux:heading>
        <flux:text class="mt-1 mb-2">@if ($best['meters'] > 0)Le plus long : {{ $best['day']->locale('fr')->isoFormat('dddd D MMMM') }}, {{ Say::distance($best['meters']) }}.@else Aucun trajet sur la période.@endif</flux:text>
        <flux:table bleed class="relative" container:class="max-h-96">
            <flux:table.columns>
                <flux:table.column>Jour</flux:table.column>
                <flux:table.column class="w-full"><span class="sr-only">Part du plus long jour</span></flux:table.column>
                <flux:table.column align="end">Distance</flux:table.column>
            </flux:table.columns>
            <flux:table.rows>
                @foreach (array_reverse($daily) as $one)
                    <flux:table.row :key="$one['day']->toDateString()">
                        <flux:table.cell>{{ $loop->first ? 'Aujourd’hui' : ucfirst($one['day']->locale('fr')->isoFormat('ddd D MMM')) }}</flux:table.cell>
                        <flux:table.cell><flux:progress :value="$one['meters']" :max="max(1, $best['meters'])" aria-hidden="true" /></flux:table.cell>
                        <flux:table.cell variant="strong" align="end">{{ $one['meters'] ? Say::distance($one['meters']) : '–' }}</flux:table.cell>
                    </flux:table.row>
                @endforeach
            </flux:table.rows>
        </flux:table>
    </flux:card>

    <flux:card>
        <flux:heading size="lg" level="2" class="mb-2">Par véhicule</flux:heading>
        @if ($vehicles->isEmpty())
            <x-empty icon="truck" title="Aucun véhicule">Les chiffres viennent des trajets de vos véhicules.</x-empty>
        @else
            <flux:table bleed>
                <flux:table.columns>
                    <flux:table.column>Véhicule</flux:table.column>
                    <flux:table.column>Distance</flux:table.column>
                    <flux:table.column align="end">Trajets</flux:table.column>
                    <flux:table.column align="end" class="hidden md:table-cell">Jours</flux:table.column>
                    <flux:table.column align="end" class="hidden sm:table-cell">Conduite</flux:table.column>
                    <flux:table.column align="end" class="hidden lg:table-cell">Pauses</flux:table.column>
                    <flux:table.column align="end">Vitesse max</flux:table.column>
                    <flux:table.column align="end" class="hidden sm:table-cell">Excès</flux:table.column>
                </flux:table.columns>
                <flux:table.rows>
                    @foreach ($vehicles as $row)
                        <flux:table.row :key="$row->vehicle->id">
                            <flux:table.cell><flux:link :href="route('vehicles.show', $row->vehicle)" wire:navigate variant="ghost" :accent="false">{{ $row->vehicle->name }}</flux:link><flux:text>{{ $row->vehicle->assignment?->driver->name ?? 'Sans chauffeur' }}</flux:text></flux:table.cell>
                            <flux:table.cell variant="strong" class="min-w-32">{{ $row->meters ? Say::distance($row->meters) : '–' }}<flux:progress :value="$row->meters" :max="$farthest" class="mt-2" aria-hidden="true" /></flux:table.cell>
                            <flux:table.cell align="end">{{ $row->trips ?: '–' }}</flux:table.cell>
                            <flux:table.cell align="end" class="hidden md:table-cell">{{ $row->days ?: '–' }}</flux:table.cell>
                            <flux:table.cell align="end" class="hidden sm:table-cell">{{ $row->moving ? Say::hours($row->moving) : '–' }}</flux:table.cell>
                            <flux:table.cell align="end" class="hidden lg:table-cell">{{ $row->paused ? Say::hours($row->paused) : '–' }}</flux:table.cell>
                            <flux:table.cell align="end">{{ $row->fastest ? "{$row->fastest} km/h" : '–' }}</flux:table.cell>
                            <flux:table.cell align="end" class="hidden sm:table-cell">{{ $row->speeding ?: '–' }}</flux:table.cell>
                        </flux:table.row>
                    @endforeach
                </flux:table.rows>
            </flux:table>
        @endif
    </flux:card>
</x-page>
