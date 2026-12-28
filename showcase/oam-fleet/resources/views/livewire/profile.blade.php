<x-page title="Mon compte" :lead="auth()->user()->email.', '.auth()->user()->role->label()">
    <div class="grid max-w-3xl gap-6">
        <flux:card><form wire:submit="rename" class="space-y-6"><flux:input wire:model="name" label="Nom" autocomplete="name" required /><flux:button type="submit" variant="primary">Enregistrer le nom</flux:button></form></flux:card>
        <flux:card><form wire:submit="changePassword" class="space-y-6"><flux:heading size="lg" level="2">Mot de passe</flux:heading><input type="text" autocomplete="username" value="{{ auth()->user()->email }}" class="hidden" aria-hidden="true" tabindex="-1" readonly><flux:input wire:model="current" type="password" label="Mot de passe actuel" autocomplete="current-password" required viewable /><flux:input wire:model="password" type="password" label="Nouveau mot de passe" description="Dix caractères au moins, avec des lettres et des chiffres." autocomplete="new-password" required viewable /><flux:button type="submit" variant="primary">Changer le mot de passe</flux:button></form></flux:card>
    </div>
</x-page>
