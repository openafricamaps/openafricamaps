@php use App\Support\Say; $me = auth()->user(); @endphp
<x-page title="Équipe" :lead="$members->count().' personne'.($members->count() > 1 ? 's' : '').' dans '.$me->organization->name">
    <x-slot:actions>@can('manage-team')<flux:button variant="primary" icon="plus" wire:click="open">Inviter une personne</flux:button>@endcan</x-slot:actions>
    <flux:card class="mb-6">
        <flux:table bleed class="relative">
            <flux:table.columns>
                <flux:table.column>Personne</flux:table.column>
                <flux:table.column class="hidden md:table-cell">Dernière visite</flux:table.column>
                <flux:table.column>Rôle</flux:table.column>
                <flux:table.column><span class="sr-only">Actions</span></flux:table.column>
            </flux:table.columns>
            <flux:table.rows>
                @foreach ($members as $member)
                    @php $mayChange = $me->can('manage-team') && ! $member->is($me) && ($member->role->value !== 'owner' || $me->role->value === 'owner'); @endphp
                    <flux:table.row :key="$member->id">
                        <flux:table.cell>
                            <div class="flex items-center gap-3">
                                <flux:avatar size="sm" :initials="Say::initials($member->name)" class="max-sm:hidden" />
                                <div>
                                    <div class="flex items-center gap-2"><flux:heading>{{ $member->name }}</flux:heading>@if ($member->is($me))<flux:badge size="sm" inset="top bottom">Vous</flux:badge>@endif @if ($member->suspended_at)<flux:badge size="sm" color="red" icon="no-symbol" inset="top bottom">Suspendu</flux:badge>@endif</div>
                                    <flux:text>{{ $member->email }}</flux:text>
                                </div>
                            </div>
                        </flux:table.cell>
                        <flux:table.cell class="hidden md:table-cell">{{ $member->last_login_at ? ucfirst(Say::ago($member->last_login_at)) : 'Jamais' }}</flux:table.cell>
                        <flux:table.cell>
                            @if ($mayChange)<flux:select x-on:change="$wire.change('{{ $member->id }}', $event.target.value)" aria-label="Rôle de {{ $member->name }}" size="sm" class="w-40! sm:w-44!">@foreach ($roles as $case)<flux:select.option value="{{ $case->value }}" :selected="$member->role === $case">{{ $case->label() }}</flux:select.option>@endforeach</flux:select>
                            @else{{ $member->role->label() }}@endif
                        </flux:table.cell>
                        <flux:table.cell align="end">@if ($mayChange)<flux:button size="sm" variant="ghost" inset="top bottom" wire:click="suspend('{{ $member->id }}')">{{ $member->suspended_at ? 'Rétablir' : 'Suspendre' }}</flux:button>@endif</flux:table.cell>
                    </flux:table.row>
                @endforeach
                @foreach ($invitations as $invitation)
                    <flux:table.row :key="$invitation->id">
                        <flux:table.cell>
                            <div class="flex items-center gap-3">
                                <flux:avatar size="sm" icon="envelope" icon:variant="micro" class="max-sm:hidden" />
                                <div><flux:heading>{{ $invitation->email }}</flux:heading><flux:text>{{ $invitation->expires_at->isPast() ? 'Invitation expirée' : 'Invitation en attente' }}</flux:text></div>
                            </div>
                        </flux:table.cell>
                        <flux:table.cell class="hidden md:table-cell">–</flux:table.cell>
                        <flux:table.cell>{{ $invitation->role->label() }}</flux:table.cell>
                        <flux:table.cell align="end"><flux:button size="sm" variant="ghost" inset="top bottom" wire:click="cancel('{{ $invitation->id }}')">Annuler</flux:button></flux:table.cell>
                    </flux:table.row>
                @endforeach
            </flux:table.rows>
        </flux:table>
    </flux:card>
    <flux:card>
        <flux:heading size="lg" level="2" class="mb-2">Ce que chaque rôle peut changer</flux:heading>
        <flux:table bleed class="relative">
            <flux:table.columns><flux:table.column>Droit</flux:table.column>@foreach (\App\Enums\Role::cases() as $case)<flux:table.column align="center">{{ $case->label() }}</flux:table.column>@endforeach</flux:table.columns>
            <flux:table.rows>
                @foreach (\App\Enums\Permission::cases() as $permission)
                    <flux:table.row :key="$permission->value">
                        <flux:table.cell variant="strong">{{ $permission->label() }}</flux:table.cell>
                        @foreach (\App\Enums\Role::cases() as $case)
                            <flux:table.cell align="center">@if ($case->allows($permission))<flux:icon.check variant="mini" class="text-green-600 dark:text-green-400" /><span class="sr-only">Oui</span>@else<flux:icon.minus variant="mini" class="text-zinc-300 dark:text-zinc-500" /><span class="sr-only">Non</span>@endif</flux:table.cell>
                        @endforeach
                    </flux:table.row>
                @endforeach
            </flux:table.rows>
        </flux:table>
    </flux:card>
    @can('manage-team')
        <flux:modal name="invite" class="w-full md:w-[30rem]">
            @if ($link)
                <div class="space-y-4"><flux:heading size="lg">Invitation prête</flux:heading><flux:text>Un e-mail est parti à {{ $email }}. Vous pouvez aussi envoyer ce lien vous-même. Il sert une fois, pendant sept jours.</flux:text><flux:input :value="$link" readonly copyable aria-label="Lien d’invitation" /><div class="flex justify-end"><flux:modal.close><flux:button variant="primary">Fermer</flux:button></flux:modal.close></div></div>
            @else
                <form wire:submit="invite" class="space-y-5"><flux:heading size="lg">Inviter une personne</flux:heading><flux:input wire:model="email" type="email" label="Adresse e-mail" required /><flux:radio.group wire:model="role" label="Rôle">@foreach ($roles as $case)<flux:radio value="{{ $case->value }}" label="{{ $case->label() }}" description="{{ $case->describe() }}" />@endforeach</flux:radio.group><div class="flex justify-end gap-2"><flux:modal.close><flux:button variant="ghost">Annuler</flux:button></flux:modal.close><flux:button type="submit" variant="primary">Inviter</flux:button></div></form>
            @endif
        </flux:modal>
    @endcan
</x-page>
