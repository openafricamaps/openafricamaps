<form wire:submit="register" class="space-y-6">
    <div>
        <flux:heading size="xl" level="1">Créer une organisation</flux:heading>
        <flux:text class="mt-1">Vous en serez le propriétaire. Vous inviterez votre équipe ensuite.</flux:text>
    </div>
    <flux:input wire:model="organization" label="Nom de l’organisation" placeholder="Transports du Fleuve" autocomplete="organization" required />
    <flux:select wire:model="timezone" label="Fuseau horaire" description="Il décide où commence et finit une journée.">
        @foreach (\App\Support\TimeZones::all() as $zone => $label)<flux:select.option value="{{ $zone }}">{{ $label }}</flux:select.option>@endforeach
    </flux:select>
    <flux:input wire:model="name" label="Votre nom" autocomplete="name" required />
    <flux:input wire:model="email" type="email" label="Adresse e-mail" autocomplete="username" required />
    <flux:input wire:model="password" type="password" label="Mot de passe" description="Dix caractères au moins, avec des lettres et des chiffres." autocomplete="new-password" required viewable />
    <flux:button type="submit" variant="primary" class="w-full">Créer l’organisation</flux:button>
    <flux:separator />
    <flux:text>Déjà un compte ? <flux:link :href="route('login')" wire:navigate>Se connecter</flux:link></flux:text>
</form>
