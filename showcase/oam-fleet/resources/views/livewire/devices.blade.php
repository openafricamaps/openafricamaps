@php use App\Support\Say; @endphp
<x-page title="Boîtiers GPS" lead="Chaque boîtier a son jeton, et n’écrit que pour son véhicule.">
    <x-slot:actions><flux:button variant="primary" icon="plus" wire:click="open">Installer un boîtier</flux:button></x-slot:actions>
    <flux:card>
        @if ($devices->isEmpty())
            <x-empty icon="signal" title="Aucun boîtier">Installez-en un pour voir un véhicule sur la carte. Tout appareil qui sait envoyer du JSON par HTTPS convient.</x-empty>
        @else
            <flux:table bleed class="relative">
                <flux:table.columns>
                    <flux:table.column>Boîtier</flux:table.column>
                    <flux:table.column>Véhicule</flux:table.column>
                    <flux:table.column class="hidden sm:table-cell">Dernier envoi</flux:table.column>
                    <flux:table.column class="hidden sm:table-cell">Jeton</flux:table.column>
                    <flux:table.column><span class="sr-only">Actions</span></flux:table.column>
                </flux:table.columns>
                <flux:table.rows>
                    @foreach ($devices as $device)
                        <flux:table.row :key="$device->id">
                            <flux:table.cell variant="strong">{{ $device->name }} @if ($device->is_simulated)<flux:badge size="sm" inset="top bottom" class="max-sm:hidden">Simulation</flux:badge>@endif<flux:text class="sm:hidden">{{ $device->last_seen_at ? ucfirst(Say::ago($device->last_seen_at)) : 'Jamais' }}</flux:text></flux:table.cell>
                            <flux:table.cell><flux:link :href="route('vehicles.show', $device->vehicle)" wire:navigate variant="subtle">{{ $device->vehicle->name }}</flux:link></flux:table.cell>
                            <flux:table.cell class="hidden sm:table-cell">{{ $device->last_seen_at ? ucfirst(Say::ago($device->last_seen_at)) : 'Jamais' }}</flux:table.cell>
                            <flux:table.cell class="hidden sm:table-cell">…{{ $device->token_hint }}</flux:table.cell>
                            <flux:table.cell align="end">
                                <flux:dropdown align="end">
                                    <flux:button size="sm" variant="ghost" icon="ellipsis-horizontal" inset="top bottom" aria-label="Actions sur {{ $device->name }}" />
                                    <flux:menu>
                                        <flux:menu.item icon="arrow-path" wire:click="renew('{{ $device->id }}')" wire:confirm="L’ancien jeton cessera aussitôt de marcher. Continuer ?">Changer le jeton</flux:menu.item>
                                        <flux:menu.item icon="no-symbol" variant="danger" wire:click="revoke('{{ $device->id }}')" wire:confirm="Couper ce boîtier ? Le véhicule n’enverra plus rien.">Couper</flux:menu.item>
                                    </flux:menu>
                                </flux:dropdown>
                            </flux:table.cell>
                        </flux:table.row>
                    @endforeach
                </flux:table.rows>
            </flux:table>
        @endif
    </flux:card>
    <flux:modal name="device" class="w-full md:w-[38rem]" wire:close="forget">
        @if ($token)
            <div class="space-y-4" @if (! $heard) wire:poll.3s @endif>
                <flux:heading size="lg">Le jeton du boîtier</flux:heading>
                <flux:text>Copiez-le maintenant : il ne sera plus jamais montré. S’il se perd, changez-le.</flux:text>
                <flux:input :value="$token" readonly copyable aria-label="Jeton" class="font-mono" />
                <flux:textarea readonly label="Un premier envoi" rows="6" resize="none" class="font-mono text-xs!">curl -X POST {{ url('/api/v1/positions') }} \
  -H "Authorization: Bearer {{ $token }}" \
  -H "Content-Type: application/json" -H "Accept: application/json" \
  -d '{"positions":[{"recorded_at":"{{ now()->toIso8601ZuluString() }}","latitude":12.6392,"longitude":-8.0028,"speed":32,"heading":90,"ignition":true,"accuracy":8}]}'</flux:textarea>
                <div role="status">@if ($heard)<flux:callout variant="success" icon="check-circle">Le boîtier a parlé {{ Say::ago($heard) }}.</flux:callout>@else<flux:callout icon="clock">En attente de son premier envoi…</flux:callout>@endif</div>
                <div class="flex justify-end"><flux:button variant="primary" wire:click="forget">J’ai copié le jeton</flux:button></div>
            </div>
        @else
            <form wire:submit="save" class="space-y-5">
                <flux:heading size="lg">Installer un boîtier</flux:heading>
                <flux:select wire:model="vehicle_id" label="Véhicule" description="S’il a déjà un boîtier, le nouveau le remplace."><flux:select.option value="">Choisir…</flux:select.option>@foreach ($vehicles as $vehicle)<flux:select.option value="{{ $vehicle->id }}">{{ $vehicle->name }}{{ $vehicle->device ? " (a déjà {$vehicle->device->name})" : '' }}</flux:select.option>@endforeach</flux:select>
                <flux:input wire:model="name" label="Nom du boîtier" placeholder="Teltonika FMB920, sous le tableau de bord" required />
                <div class="flex justify-end gap-2"><flux:modal.close><flux:button variant="ghost">Annuler</flux:button></flux:modal.close><flux:button type="submit" variant="primary">Créer le jeton</flux:button></div>
            </form>
        @endif
    </flux:modal>
</x-page>
