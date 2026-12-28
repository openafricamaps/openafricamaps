@php use App\Support\Say; @endphp
<x-page title="Incidents" lead="Pannes, accidents, vols et contrôles.">
    <x-slot:actions>@can('manage-incidents')<flux:button variant="primary" icon="plus" wire:click="open">Déclarer un incident</flux:button>@endcan</x-slot:actions>
    <flux:select wire:model.live="status" aria-label="État" class="mb-4 sm:w-52!"><flux:select.option value="current">En cours de suivi</flux:select.option><flux:select.option value="closed">Clos</flux:select.option><flux:select.option value="all">Tous</flux:select.option></flux:select>
    <flux:card>
        @if ($incidents->isEmpty())
            <x-empty icon="exclamation-triangle" :title="$status === 'current' ? 'Aucun incident en cours' : 'Aucun incident'">Un incident garde l’heure, le lieu, les photos et tout ce que l’équipe a fait.</x-empty>
        @else
            <flux:table bleed :paginate="$incidents->hasPages() ? $incidents : null">
                <flux:table.columns>
                    <flux:table.column class="hidden sm:table-cell">N°</flux:table.column>
                    <flux:table.column>Incident</flux:table.column>
                    <flux:table.column class="hidden md:table-cell">Véhicule</flux:table.column>
                    <flux:table.column class="hidden lg:table-cell">Quand</flux:table.column>
                    <flux:table.column>Gravité</flux:table.column>
                    <flux:table.column class="hidden sm:table-cell">État</flux:table.column>
                </flux:table.columns>
                <flux:table.rows>
                    @foreach ($incidents as $incident)
                        <flux:table.row :key="$incident->id">
                            <flux:table.cell class="hidden sm:table-cell">{{ $incident->number }}</flux:table.cell>
                            <flux:table.cell class="whitespace-normal"><flux:link :href="route('incidents.show', $incident)" wire:navigate variant="ghost" :accent="false">{{ $incident->title }}</flux:link> @if ($incident->is_demo)<x-demo />@endif<flux:text>{{ $incident->kind->label() }}</flux:text></flux:table.cell>
                            <flux:table.cell class="hidden md:table-cell">{{ $incident->vehicle->name }}@if ($incident->driver)<flux:text>{{ $incident->driver->name }}</flux:text>@endif</flux:table.cell>
                            <flux:table.cell class="hidden lg:table-cell">{{ ucfirst(Say::moment($incident->occurred_at)) }}</flux:table.cell>
                            <flux:table.cell><x-severity :severity="$incident->severity" /></flux:table.cell>
                            <flux:table.cell class="hidden sm:table-cell"><flux:badge size="sm" :color="$incident->status->color()" inset="top bottom">{{ $incident->status->label() }}</flux:badge></flux:table.cell>
                        </flux:table.row>
                    @endforeach
                </flux:table.rows>
            </flux:table>
        @endif
    </flux:card>
    @can('manage-incidents')
        <flux:modal name="incident" class="w-full md:w-[34rem]"><form wire:submit="save" class="space-y-5">
            <flux:heading size="lg">Déclarer un incident</flux:heading>
            <div class="grid gap-5 sm:grid-cols-2">
                <flux:select wire:model="vehicle_id" label="Véhicule"><flux:select.option value="">Choisir…</flux:select.option>@foreach ($vehicles as $vehicle)<flux:select.option value="{{ $vehicle->id }}">{{ $vehicle->name }}</flux:select.option>@endforeach</flux:select>
                <flux:input wire:model="occurred_at" type="datetime-local" label="Quand" required />
                <flux:select wire:model="kind" label="Type">@foreach (\App\Enums\IncidentKind::cases() as $case)<flux:select.option value="{{ $case->value }}">{{ $case->label() }}</flux:select.option>@endforeach</flux:select>
                <flux:select wire:model="severity" label="Gravité">@foreach (\App\Enums\IncidentSeverity::cases() as $case)<flux:select.option value="{{ $case->value }}">{{ $case->label() }}</flux:select.option>@endforeach</flux:select>
            </div>
            <flux:input wire:model="title" label="En quelques mots" placeholder="Pneu éclaté sur la route de Koulikoro" required />
            <flux:textarea wire:model="description" label="Détails" badge="Facultatif" rows="3" />
            <flux:checkbox wire:model="here" label="Noter la dernière position du véhicule" />
            <x-files :files="$files" />
            <div class="flex justify-end gap-2"><flux:modal.close><flux:button variant="ghost">Annuler</flux:button></flux:modal.close><flux:button type="submit" variant="primary">Déclarer</flux:button></div>
        </form></flux:modal>
    @endcan
</x-page>
