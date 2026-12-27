<div>
    @if ($invitation === null)
        <h1 class="text-2xl font-semibold">Cette invitation n’est plus valable</h1>
        <p class="mt-2 text-soft">Elle a servi, elle a été annulée, ou ses sept jours sont passés. Demandez-en une autre à la personne qui vous a invité(e).</p>
        <p class="mt-5"><a href="{{ route('login') }}" wire:navigate class="text-petrol underline underline-offset-4">Se connecter</a></p>
    @else
        <form wire:submit="accept" class="space-y-5">
            <div>
                <h1 class="text-2xl font-semibold text-balance">Rejoindre {{ $invitation->organization->name }}</h1>
                <p class="mt-1 text-soft">Votre rôle : {{ $invitation->role->label() }}. {{ $invitation->role->describe() }}.</p>
            </div>
            <flux:input value="{{ $invitation->email }}" label="Adresse e-mail" autocomplete="username" readonly />
            <flux:input wire:model="name" label="Votre nom" autocomplete="name" required autofocus />
            <flux:input wire:model="password" type="password" label="Mot de passe" description="Dix caractères au moins, avec des lettres et des chiffres." autocomplete="new-password" required viewable />
            <flux:button type="submit" variant="primary" class="w-full">Rejoindre</flux:button>
        </form>
    @endif
</div>
