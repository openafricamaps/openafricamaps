@php use App\Support\Say; @endphp
<x-page title="Alertes" lead="Zones, vitesse, silences et échéances.">
    <x-slot:actions>
        @can('handle-alerts')
            @if ($status === 'open' && $alerts->total() > 0)<flux:button wire:click="acknowledgeAll" wire:confirm="Marquer {{ $alerts->total() }} alertes comme traitées ?">Tout traiter ({{ $alerts->total() }})</flux:button>@endif
        @endcan
    </x-slot:actions>
    <div class="mb-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <flux:select wire:model.live="status" aria-label="État" class="sm:w-44!"><flux:select.option value="open">À traiter</flux:select.option><flux:select.option value="done">Traitées</flux:select.option><flux:select.option value="all">Toutes</flux:select.option></flux:select>
        <flux:select wire:model.live="type" aria-label="Type" class="sm:w-52!"><flux:select.option value="">Tous les types</flux:select.option>@foreach (\App\Enums\AlertType::cases() as $case)<flux:select.option value="{{ $case->value }}">{{ $case->label() }}</flux:select.option>@endforeach</flux:select>
        <flux:select wire:model.live="vehicleId" aria-label="Véhicule" class="max-sm:col-span-2 sm:w-60!"><flux:select.option value="">Toute la flotte</flux:select.option>@foreach ($vehicles as $vehicle)<flux:select.option value="{{ $vehicle->id }}">{{ $vehicle->name }}</flux:select.option>@endforeach</flux:select>
    </div>
    <div wire:loading.class="opacity-60" wire:target="status, type, vehicleId, gotoPage, nextPage, previousPage">
        @if ($alerts->isEmpty())
            <flux:card><x-empty icon="bell" :title="$status === 'open' ? 'Rien à traiter' : 'Aucune alerte ne correspond'">Une alerte arrive ici dès qu’un véhicule entre dans une zone, roule trop vite, ou se tait en route.</x-empty></flux:card>
        @else
            <flux:item.group>
                @foreach ($alerts as $alert)
                    <flux:item wire:key="{{ $alert->id }}">
                        <flux:item.media><flux:icon :icon="$alert->type->icon()" class="size-5 text-zinc-400" /></flux:item.media>
                        <flux:item.heading>{{ $alert->title }}</flux:item.heading>
                        <flux:item.subheading>
                            <flux:link :href="route('vehicles.show', $alert->vehicle_id)" wire:navigate variant="subtle">{{ $alert->vehicle->name }}</flux:link>, {{ Say::moment($alert->occurred_at) }}
                            @if ($alert->acknowledged_at)<span class="block">Traitée {{ $alert->acknowledger ? "par {$alert->acknowledger->name}" : '' }}, {{ Say::moment($alert->acknowledged_at) }}</span>@endif
                        </flux:item.subheading>
                        <flux:item.actions>
                            @if ($alert->location)<flux:button size="sm" variant="ghost" :href="route('history', ['vehicule' => $alert->vehicle_id, 'jour' => $alert->occurred_at->setTimezone(Say::zone())->toDateString()])" wire:navigate>Voir le trajet</flux:button>@endif
                            @if (! $alert->acknowledged_at) @can('handle-alerts')<flux:button size="sm" wire:click="acknowledge('{{ $alert->id }}')">Traiter</flux:button>@endcan @endif
                        </flux:item.actions>
                    </flux:item>
                @endforeach
            </flux:item.group>
        @endif
    </div>
    @if ($alerts->hasPages())<flux:pagination :paginator="$alerts" class="mt-4" />@endif
</x-page>
