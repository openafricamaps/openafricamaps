<div>
    @if ($invitation === null)
        <flux:heading size="xl" level="1">Cette invitation n’est plus valable</flux:heading>
        <flux:text class="mt-1">Elle a servi, elle a été annulée, ou ses sept jours sont passés. Demandez-en une autre à la personne qui vous a invité(e).</flux:text>
        <flux:text class="mt-5"><flux:link :href="route('login')" wire:navigate>Se connecter</flux:link></flux:text>
    @else
        <form wire:submit="accept" class="space-y-6">
            <div>
                <flux:heading size="xl" level="1">Rejoindre {{ $invitation->organization->name }}</flux:heading>
                <flux:text class="mt-1">Votre rôle : {{ $invitation->role->label() }}. {{ $invitation->role->describe() }}.</flux:text>
            </div>
            <flux:input value="{{ $invitation->email }}" label="Adresse e-mail" autocomplete="username" readonly />
            <flux:input wire:model="name" label="Votre nom" autocomplete="name" required autofocus />
            <flux:input wire:model="password" type="password" label="Mot de passe" description="Dix caractères au moins, avec des lettres et des chiffres." autocomplete="new-password" required viewable />
            <flux:button type="submit" variant="primary" class="w-full">Rejoindre</flux:button>
        </form>
    @endif
</div>
