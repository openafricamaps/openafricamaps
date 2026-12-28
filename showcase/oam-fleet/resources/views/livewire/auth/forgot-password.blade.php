<form wire:submit="send" class="space-y-6">
    <flux:heading size="xl" level="1">Mot de passe oublié</flux:heading>
    @if ($sent)
        <flux:callout icon="envelope">Si cette adresse a un compte, un lien vient de partir. Il est valable une heure.</flux:callout>
    @else
        <flux:text>Nous vous envoyons un lien pour en choisir un autre.</flux:text>
        <flux:input wire:model="email" type="email" label="Adresse e-mail" autocomplete="username" required autofocus />
        <flux:button type="submit" variant="primary" class="w-full">Envoyer le lien</flux:button>
    @endif
    <flux:text class="mt-5"><flux:link :href="route('login')" wire:navigate>Revenir à la connexion</flux:link></flux:text>
</form>
