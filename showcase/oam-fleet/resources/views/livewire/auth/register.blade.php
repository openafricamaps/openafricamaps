<form wire:submit="register" class="space-y-5">
    <div>
        <h1 class="text-2xl font-semibold">Créer une organisation</h1>
        <p class="mt-1 text-soft">Vous en serez le propriétaire. Vous inviterez votre équipe ensuite.</p>
    </div>
    <flux:input wire:model="organization" label="Nom de l’organisation" placeholder="Transports du Fleuve" autocomplete="organization" required />
    <flux:select wire:model="timezone" label="Fuseau horaire" description="Il décide où commence et finit une journée.">
        @foreach (\App\Support\TimeZones::all() as $zone => $label)<flux:select.option value="{{ $zone }}">{{ $label }}</flux:select.option>@endforeach
    </flux:select>
    <flux:input wire:model="name" label="Votre nom" autocomplete="name" required />
    <flux:input wire:model="email" type="email" label="Adresse e-mail" autocomplete="username" required />
    <flux:input wire:model="password" type="password" label="Mot de passe" description="Dix caractères au moins, avec des lettres et des chiffres." autocomplete="new-password" required viewable />
    <flux:button type="submit" variant="primary" class="w-full">Créer l’organisation</flux:button>
    <p class="border-t border-line pt-5 text-soft">Déjà un compte ? <a href="{{ route('login') }}" wire:navigate class="text-petrol underline underline-offset-4">Se connecter</a></p>
</form>
