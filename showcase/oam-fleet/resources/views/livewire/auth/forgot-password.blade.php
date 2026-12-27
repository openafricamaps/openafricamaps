<form wire:submit="send" class="space-y-5">
    <h1 class="text-2xl font-semibold">Mot de passe oublié</h1>
    @if ($sent)
        <flux:callout icon="envelope">Si cette adresse a un compte, un lien vient de partir. Il est valable une heure.</flux:callout>
    @else
        <p class="text-soft">Nous vous envoyons un lien pour en choisir un autre.</p>
        <flux:input wire:model="email" type="email" label="Adresse e-mail" autocomplete="username" required autofocus />
        <flux:button type="submit" variant="primary" class="w-full">Envoyer le lien</flux:button>
    @endif
    <p><a href="{{ route('login') }}" wire:navigate class="text-petrol underline underline-offset-4">Revenir à la connexion</a></p>
</form>
