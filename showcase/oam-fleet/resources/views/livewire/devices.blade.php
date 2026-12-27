@php use App\Support\Say; @endphp
<x-page title="Boîtiers GPS" lead="Chaque boîtier a son jeton, et n’écrit que pour son véhicule.">
    <x-slot:actions><flux:button variant="primary" icon="plus" wire:click="open">Installer un boîtier</flux:button></x-slot:actions>
    <div class="sheet overflow-x-auto">
        @if ($devices->isEmpty())<x-empty title="Aucun boîtier">Installez-en un pour voir un véhicule sur la carte. Tout appareil qui sait envoyer du JSON par HTTPS convient.</x-empty>
        @else
            <table class="grid-table">
                <thead><tr><th>Boîtier</th><th>Véhicule</th><th>Dernier envoi</th><th class="hidden sm:table-cell">Jeton</th><th><span class="sr-only">Actions</span></th></tr></thead>
                <tbody>@foreach ($devices as $device)
                    <tr wire:key="{{ $device->id }}"><td class="font-medium">{{ $device->name }} @if ($device->is_simulated)<span class="rounded-sm border border-line-strong px-1.5 text-xs font-normal text-soft">Simulation</span>@endif</td><td><a href="{{ route('vehicles.show', $device->vehicle) }}" wire:navigate class="underline-offset-4 hover:underline">{{ $device->vehicle->name }}</a></td><td>{{ $device->last_seen_at ? ucfirst(Say::ago($device->last_seen_at)) : 'Jamais' }}</td><td class="reading hidden text-soft sm:table-cell">…{{ $device->token_hint }}</td>
                        <td class="text-end"><flux:dropdown align="end"><flux:button size="sm" variant="ghost" icon="ellipsis-horizontal" aria-label="Actions sur {{ $device->name }}" /><flux:menu><flux:menu.item icon="arrow-path" wire:click="renew('{{ $device->id }}')" wire:confirm="L’ancien jeton cessera aussitôt de marcher. Continuer ?">Changer le jeton</flux:menu.item><flux:menu.item icon="no-symbol" variant="danger" wire:click="revoke('{{ $device->id }}')" wire:confirm="Couper ce boîtier ? Le véhicule n’enverra plus rien.">Couper</flux:menu.item></flux:menu></flux:dropdown></td></tr>@endforeach
                </tbody>
            </table>
        @endif
    </div>
    <flux:modal name="device" class="w-full md:w-[38rem]" wire:close="forget">
        @if ($token)
            <div class="space-y-4" @if (! $heard) wire:poll.3s @endif>
                <flux:heading size="lg">Le jeton du boîtier</flux:heading>
                <flux:text>Copiez-le maintenant : il ne sera plus jamais montré. S’il se perd, changez-le.</flux:text>
                <flux:input :value="$token" readonly copyable aria-label="Jeton" class="font-mono" />
                <div><p class="mb-1.5 text-sm font-medium">Un premier envoi</p><pre class="overflow-x-auto rounded-md border border-line bg-sunk p-3 text-xs leading-relaxed"><code>curl -X POST {{ url('/api/v1/positions') }} \
  -H "Authorization: Bearer {{ $token }}" \
  -H "Content-Type: application/json" -H "Accept: application/json" \
  -d '{"positions":[{"recorded_at":"{{ now()->toIso8601ZuluString() }}","latitude":12.6392,"longitude":-8.0028,"speed":32,"heading":90,"ignition":true,"accuracy":8}]}'</code></pre></div>
                <p class="flex items-center gap-2 text-sm" role="status">@if ($heard)<i class="size-2 rounded-full bg-moving" aria-hidden="true"></i> Le boîtier a parlé {{ Say::ago($heard) }}.@else<i class="size-2 rounded-full bg-idling" aria-hidden="true"></i> En attente de son premier envoi…@endif</p>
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
