<x-page title="Réglages" lead="Ils valent pour toute l’organisation.">
    <flux:card class="max-w-3xl"><form wire:submit="save" class="space-y-6">
        <flux:input wire:model="name" label="Nom de l’organisation" required />
        <flux:select wire:model="timezone" label="Fuseau horaire" description="Il décide où commence et finit une journée.">@foreach ($zones as $zone => $label)<flux:select.option value="{{ $zone }}">{{ $label }}</flux:select.option>@endforeach</flux:select>
        <flux:input wire:model="speed_limit_kmh" type="number" label="Vitesse à ne pas dépasser, en km/h" description="Une alerte part après deux positions de suite, 5 km/h au-dessus. Un véhicule peut avoir la sienne." inputmode="numeric" required />
        <flux:input wire:model="silence_minutes" type="number" label="Silence avant de prévenir, en minutes" description="Pour un véhicule qui roulait et n’envoie plus rien." inputmode="numeric" required />
        <flux:input wire:model="retention_days" type="number" label="Garder les positions, en jours" description="Les plus vieilles sont effacées chaque nuit. Les trajets restent." inputmode="numeric" required />
        <flux:button type="submit" variant="primary">Enregistrer</flux:button>
    </form></flux:card>
</x-page>
