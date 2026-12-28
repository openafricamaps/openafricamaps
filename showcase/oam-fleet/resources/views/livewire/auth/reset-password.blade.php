<form wire:submit="save" class="space-y-6">
    <flux:heading size="xl" level="1">Nouveau mot de passe</flux:heading>
    <flux:input wire:model="email" type="email" label="Adresse e-mail" autocomplete="username" required />
    <flux:input wire:model="password" type="password" label="Mot de passe" description="Dix caractères au moins, avec des lettres et des chiffres." autocomplete="new-password" required viewable />
    <flux:button type="submit" variant="primary" class="w-full">Changer le mot de passe</flux:button>
</form>
