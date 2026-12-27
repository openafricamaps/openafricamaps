<flux:modal name="vehicle" class="w-full md:w-[30rem]">
    <form wire:submit="save" class="space-y-5">
        <flux:heading size="lg">{{ $title }}</flux:heading>
        <flux:input wire:model="form.name" label="Nom" description="Celui que l’équipe utilise au téléphone." placeholder="Camion 12" required />
        <div class="grid gap-5 sm:grid-cols-2">
            <flux:input wire:model="form.plate" label="Plaque" placeholder="BA 1234 MD" required />
            <flux:select wire:model="form.kind" label="Type">@foreach (\App\Enums\VehicleKind::cases() as $case)<flux:select.option value="{{ $case->value }}">{{ $case->label() }}</flux:select.option>@endforeach</flux:select>
            <flux:input wire:model="form.model" label="Modèle" badge="Facultatif" placeholder="Hilux" />
            <flux:input wire:model="form.year" type="number" label="Année" badge="Facultatif" inputmode="numeric" />
        </div>
        <flux:input wire:model="form.speed_limit_kmh" type="number" label="Vitesse à ne pas dépasser, en km/h" badge="Facultatif" description="Sans valeur, celle de l’organisation." inputmode="numeric" />
        <div class="flex justify-end gap-2"><flux:modal.close><flux:button variant="ghost">Annuler</flux:button></flux:modal.close><flux:button type="submit" variant="primary">Enregistrer</flux:button></div>
    </form>
</flux:modal>
