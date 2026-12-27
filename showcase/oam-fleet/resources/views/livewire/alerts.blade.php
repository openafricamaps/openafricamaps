@php use App\Support\Say; @endphp
<x-page title="Alertes" lead="Zones, vitesse, silences et échéances.">
    <x-slot:actions>
        @can('handle-alerts')
            @if ($status === 'open' && $alerts->total() > 0)<flux:button wire:click="acknowledgeAll" wire:confirm="Marquer {{ $alerts->total() }} alertes comme traitées ?">Tout traiter ({{ $alerts->total() }})</flux:button>@endif
        @endcan
    </x-slot:actions>
    <div class="mb-3 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <flux:select wire:model.live="status" aria-label="État" class="sm:w-44!"><flux:select.option value="open">À traiter</flux:select.option><flux:select.option value="done">Traitées</flux:select.option><flux:select.option value="all">Toutes</flux:select.option></flux:select>
        <flux:select wire:model.live="type" aria-label="Type" class="sm:w-52!"><flux:select.option value="">Tous les types</flux:select.option>@foreach (\App\Enums\AlertType::cases() as $case)<flux:select.option value="{{ $case->value }}">{{ $case->label() }}</flux:select.option>@endforeach</flux:select>
        <flux:select wire:model.live="vehicleId" aria-label="Véhicule" class="max-sm:col-span-2 sm:w-60!"><flux:select.option value="">Toute la flotte</flux:select.option>@foreach ($vehicles as $vehicle)<flux:select.option value="{{ $vehicle->id }}">{{ $vehicle->name }}</flux:select.option>@endforeach</flux:select>
    </div>
    <div class="sheet" wire:loading.class="opacity-60" wire:target="status, type, vehicleId, gotoPage, nextPage, previousPage">
        @if ($alerts->isEmpty())
            <x-empty :title="$status === 'open' ? 'Rien à traiter' : 'Aucune alerte ne correspond'">Une alerte arrive ici dès qu’un véhicule entre dans une zone, roule trop vite, ou se tait en route.</x-empty>
        @else
            <ul>
                @foreach ($alerts as $alert)
                    <li class="flex items-center gap-x-4 border-b border-line px-4 py-3 last:border-b-0" wire:key="{{ $alert->id }}">
                        <flux:icon :icon="$alert->type->icon()" class="size-5 shrink-0 text-soft" />
                        <div class="min-w-0 flex-1">
                            <p class="font-medium">{{ $alert->title }}</p>
                            <p class="text-sm text-soft"><a href="{{ route('vehicles.show', $alert->vehicle_id) }}" wire:navigate class="underline-offset-4 hover:underline">{{ $alert->vehicle->name }}</a>, {{ Say::moment($alert->occurred_at) }}@if ($alert->location)<a href="{{ route('history', ['vehicule' => $alert->vehicle_id, 'jour' => $alert->occurred_at->setTimezone(Say::zone())->toDateString()]) }}" wire:navigate class="block underline underline-offset-4 sm:hidden">Voir le trajet</a>@endif</p>
                        </div>
                        @if ($alert->location)<flux:button size="sm" variant="ghost" class="max-sm:hidden!" :href="route('history', ['vehicule' => $alert->vehicle_id, 'jour' => $alert->occurred_at->setTimezone(Say::zone())->toDateString()])" wire:navigate>Voir le trajet</flux:button>@endif
                        @if ($alert->acknowledged_at)<p class="max-w-[40%] text-end text-sm text-soft">Traitée {{ $alert->acknowledger ? "par {$alert->acknowledger->name}" : '' }}, {{ Say::moment($alert->acknowledged_at) }}</p>
                        @else @can('handle-alerts')<flux:button size="sm" wire:click="acknowledge('{{ $alert->id }}')">Traiter</flux:button>@endcan @endif
                    </li>
                @endforeach
            </ul>
        @endif
    </div>
    @if ($alerts->hasPages())<flux:pagination :paginator="$alerts" class="mt-4" />@endif
</x-page>
