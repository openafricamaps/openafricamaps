@php use App\Support\Say; @endphp
<x-page title="Incidents" lead="Pannes, accidents, vols et contrôles.">
    <x-slot:actions>@can('manage-incidents')<flux:button variant="primary" icon="plus" wire:click="open">Déclarer un incident</flux:button>@endcan</x-slot:actions>
    <flux:select wire:model.live="status" aria-label="État" class="mb-3 sm:w-52!"><flux:select.option value="current">En cours de suivi</flux:select.option><flux:select.option value="closed">Clos</flux:select.option><flux:select.option value="all">Tous</flux:select.option></flux:select>
    <div class="sheet">
        @forelse ($incidents as $incident)
            <a href="{{ route('incidents.show', $incident) }}" wire:navigate wire:key="{{ $incident->id }}" class="flex flex-wrap items-center gap-x-5 gap-y-1 border-b border-line px-4 py-3 last:border-b-0 hover:bg-sunk">
                <span class="w-12 text-soft">n° {{ $incident->number }}</span>
                <span class="min-w-0 flex-1 basis-64"><span class="block font-medium">{{ $incident->title }} @if ($incident->is_demo)<x-demo />@endif</span><span class="block text-sm text-soft">{{ $incident->kind->label() }}, {{ $incident->vehicle->name }}{{ $incident->driver ? ", {$incident->driver->name}" : '' }}, {{ Say::moment($incident->occurred_at) }}</span></span>
                <x-severity :severity="$incident->severity" />
                <span class="w-20 text-sm text-soft">{{ $incident->status->label() }}</span>
            </a>
        @empty<x-empty :title="$status === 'current' ? 'Aucun incident en cours' : 'Aucun incident'">Un incident garde l’heure, le lieu, les photos et tout ce que l’équipe a fait.</x-empty>@endforelse
    </div>
    @if ($incidents->hasPages())<flux:pagination :paginator="$incidents" class="mt-4" />@endif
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
