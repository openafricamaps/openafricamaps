<x-page title="Mon compte" :lead="auth()->user()->email.', '.auth()->user()->role->label()">
    <div class="grid max-w-3xl gap-5">
        <form wire:submit="rename" class="sheet space-y-5 p-5"><flux:input wire:model="name" label="Nom" autocomplete="name" required /><flux:button type="submit" variant="primary">Enregistrer le nom</flux:button></form>
        <form wire:submit="changePassword" class="sheet space-y-5 p-5"><h2 class="font-semibold">Mot de passe</h2><input type="text" autocomplete="username" value="{{ auth()->user()->email }}" class="hidden" aria-hidden="true" tabindex="-1" readonly><flux:input wire:model="current" type="password" label="Mot de passe actuel" autocomplete="current-password" required viewable /><flux:input wire:model="password" type="password" label="Nouveau mot de passe" description="Dix caractères au moins, avec des lettres et des chiffres." autocomplete="new-password" required viewable /><flux:button type="submit" variant="primary">Changer le mot de passe</flux:button></form>
    </div>
</x-page>
