@php use App\Support\Say; $me = auth()->user(); @endphp
<x-page title="Équipe" :lead="$members->count().' personne'.($members->count() > 1 ? 's' : '').' dans '.$me->organization->name">
    <x-slot:actions>@can('manage-team')<flux:button variant="primary" icon="plus" wire:click="open">Inviter une personne</flux:button>@endcan</x-slot:actions>
    <div class="sheet"><ul>
        @foreach ($members as $member)
            <li class="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-4 py-3 last:border-b-0" wire:key="{{ $member->id }}">
                <flux:avatar size="sm" :initials="Say::initials($member->name)" />
                <div class="min-w-0 flex-1 basis-52"><p class="font-medium">{{ $member->name }} @if ($member->is($me))<span class="font-normal text-soft">(vous)</span>@endif @if ($member->suspended_at)<span class="text-sm font-normal text-lost">Suspendu</span>@endif</p><p class="truncate text-sm text-soft">{{ $member->email }}{{ $member->last_login_at ? ', vu '.Say::ago($member->last_login_at) : '' }}</p></div>
                @if ($me->can('manage-team') && ! $member->is($me) && ($member->role->value !== 'owner' || $me->role->value === 'owner'))
                    <flux:select x-on:change="$wire.change('{{ $member->id }}', $event.target.value)" aria-label="Rôle de {{ $member->name }}" size="sm" class="w-44!">@foreach ($roles as $case)<flux:select.option value="{{ $case->value }}" :selected="$member->role === $case">{{ $case->label() }}</flux:select.option>@endforeach</flux:select>
                    <flux:button size="sm" variant="ghost" wire:click="suspend('{{ $member->id }}')">{{ $member->suspended_at ? 'Rétablir' : 'Suspendre' }}</flux:button>
                @else<p class="text-sm text-soft">{{ $member->role->label() }}</p>@endif
            </li>
        @endforeach
        @foreach ($invitations as $invitation)
            <li class="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-4 py-3 last:border-b-0" wire:key="{{ $invitation->id }}"><span class="grid size-8 place-items-center rounded-md border border-dashed border-line-strong"><flux:icon.envelope variant="micro" class="text-soft" /></span><div class="min-w-0 flex-1 basis-52"><p class="font-medium">{{ $invitation->email }}</p><p class="text-sm text-soft">{{ $invitation->expires_at->isPast() ? 'Invitation expirée' : 'Invitation en attente' }}, {{ $invitation->role->label() }}</p></div><flux:button size="sm" variant="ghost" wire:click="cancel('{{ $invitation->id }}')">Annuler</flux:button></li>
        @endforeach
    </ul></div>
    <section class="sheet mt-5 overflow-x-auto" aria-labelledby="roles">
        <h2 id="roles" class="px-4 pt-4 pb-1 font-semibold">Ce que chaque rôle peut changer</h2>
        <table class="grid-table"><thead><tr><th>Droit</th>@foreach (\App\Enums\Role::cases() as $case)<th class="text-center!">{{ $case->label() }}</th>@endforeach</tr></thead>
            <tbody>@foreach (\App\Enums\Permission::cases() as $permission)<tr><td>{{ $permission->label() }}</td>@foreach (\App\Enums\Role::cases() as $case)<td class="text-center">@if ($case->allows($permission))<flux:icon.check variant="micro" class="mx-auto text-petrol" /><span class="sr-only">Oui</span>@else<span class="text-soft" aria-hidden="true">–</span><span class="sr-only">Non</span>@endif</td>@endforeach</tr>@endforeach</tbody></table>
    </section>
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
