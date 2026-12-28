<form wire:submit="login" class="space-y-6">
    <div>
        <flux:heading size="xl" level="1">Se connecter</flux:heading>
        <flux:text class="mt-1">Pour voir où est votre flotte.</flux:text>
    </div>
    @if (session('status'))<flux:callout icon="check-circle" variant="success">{{ session('status') }}</flux:callout>@endif
    <flux:input wire:model="email" type="email" label="Adresse e-mail" autocomplete="username" required autofocus />
    <flux:input wire:model="password" type="password" label="Mot de passe" autocomplete="current-password" required viewable />
    <div class="flex flex-wrap items-center justify-between gap-3">
        <flux:checkbox wire:model="remember" label="Rester connecté" />
        <flux:link :href="route('password.request')" wire:navigate class="text-sm">Mot de passe oublié</flux:link>
    </div>
    <flux:button type="submit" variant="primary" class="w-full">Se connecter</flux:button>
    <flux:separator />
    <flux:text>Pas encore de compte ? <flux:link :href="route('register')" wire:navigate>Créer une organisation</flux:link></flux:text>
</form>
