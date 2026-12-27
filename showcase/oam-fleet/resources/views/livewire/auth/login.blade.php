<form wire:submit="login" class="space-y-5">
    <div>
        <h1 class="text-2xl font-semibold">Se connecter</h1>
        <p class="mt-1 text-soft">Pour voir où est votre flotte.</p>
    </div>
    @if (session('status'))<flux:callout icon="check-circle" variant="success">{{ session('status') }}</flux:callout>@endif
    <flux:input wire:model="email" type="email" label="Adresse e-mail" autocomplete="username" required autofocus />
    <flux:input wire:model="password" type="password" label="Mot de passe" autocomplete="current-password" required viewable />
    <div class="flex flex-wrap items-center justify-between gap-3">
        <flux:checkbox wire:model="remember" label="Rester connecté" />
        <a href="{{ route('password.request') }}" wire:navigate class="text-sm text-petrol underline underline-offset-4">Mot de passe oublié</a>
    </div>
    <flux:button type="submit" variant="primary" class="w-full">Se connecter</flux:button>
    <p class="border-t border-line pt-5 text-soft">Pas encore de compte ? <a href="{{ route('register') }}" wire:navigate class="text-petrol underline underline-offset-4">Créer une organisation</a></p>
</form>
