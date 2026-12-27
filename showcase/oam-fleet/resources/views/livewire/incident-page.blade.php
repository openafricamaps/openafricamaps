@php use App\Enums\IncidentStatus; use App\Support\Say; @endphp
<x-page :title="$incident->title" :back="route('incidents')" backLabel="Incidents">
    <p class="-mt-3 mb-5 flex flex-wrap items-center gap-x-4 gap-y-1 text-soft"><span>n° {{ $incident->number }}</span><span>{{ $incident->kind->label() }}</span><x-severity :severity="$incident->severity" />@if ($incident->is_demo)<x-demo />@endif</p>
    <div class="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <section class="sheet order-2 lg:order-1" aria-labelledby="story">
            <h2 id="story" class="border-b border-line px-4 py-3 font-semibold sm:px-5">Suivi</h2>
            <ol class="px-4 sm:px-5">
                <li class="border-b border-line py-4"><p class="text-sm text-soft">Déclaré {{ $incident->reporter ? "par {$incident->reporter->name}" : '' }}, {{ Say::moment($incident->created_at) }}</p>@if ($incident->description)<p class="mt-1 max-w-[70ch] whitespace-pre-line">{{ $incident->description }}</p>@endif</li>
                @foreach ($notes as $note)<li class="border-b border-line py-4" wire:key="{{ $note->id }}"><p class="text-sm text-soft">{{ $note->user_name }}, {{ Say::moment($note->created_at) }}</p>@if ($note->status)<p class="mt-1 font-medium">Passe à « {{ IncidentStatus::from($note->status instanceof IncidentStatus ? $note->status->value : $note->status)->label() }} »</p>@endif @if ($note->body)<p class="mt-1 max-w-[70ch] whitespace-pre-line">{{ $note->body }}</p>@endif</li>@endforeach
            </ol>
            @can('manage-incidents')
                <form wire:submit="note" class="space-y-4 px-4 py-4 sm:px-5"><flux:textarea wire:model="body" label="Ajouter une note" rows="3" placeholder="Le dépanneur arrive vers 16 h." /><x-files :files="$files" /><flux:button type="submit" variant="primary">Ajouter</flux:button></form>
            @endcan
        </section>
        <div class="order-1 space-y-5 lg:order-2">
            <section class="sheet px-4 py-4">
                <h2 class="mb-3 font-semibold">État</h2>
                <div class="grid grid-cols-3 gap-1.5">@foreach (IncidentStatus::cases() as $case)<button type="button" wire:click="move('{{ $case->value }}')" aria-pressed="{{ $incident->status === $case ? 'true' : 'false' }}" @cannot('manage-incidents') disabled @endcannot @class(['min-h-10 rounded-md border px-1 text-sm', 'border-petrol bg-petrol-soft font-medium' => $incident->status === $case, 'border-line-strong enabled:hover:bg-sunk disabled:opacity-60' => $incident->status !== $case])>{{ $case->label() }}</button>@endforeach</div>
            </section>
            <section class="sheet px-4 py-4">
                <dl class="space-y-2.5 text-sm">
                    <div><dt class="text-soft">Quand</dt><dd>{{ ucfirst(Say::moment($incident->occurred_at)) }}</dd></div>
                    <div><dt class="text-soft">Véhicule</dt><dd><a href="{{ route('vehicles.show', $incident->vehicle_id) }}" wire:navigate class="underline underline-offset-4">{{ $incident->vehicle->name }}</a>, <span class="reading">{{ $incident->vehicle->plate }}</span></dd></div>
                    <div><dt class="text-soft">Au volant</dt><dd>{{ $incident->driver?->name ?? 'Personne d’affecté' }}</dd></div>
                    <div><dt class="text-soft">Où</dt><dd>{{ $incident->place ?? ($incident->location ? 'Lieu sans nom' : 'Lieu non noté') }}</dd></div>
                </dl>
                @if ($incident->location)<div class="mt-3 h-56 overflow-hidden rounded-md border border-line" wire:ignore><x-oam-map lang="fr" :center="$incident->location" :zoom="15" :markers="[['at' => $incident->location, 'label' => $incident->kind->label(), 'color' => '#b23a22', 'id' => 'incident']]" label="Lieu de l’incident : {{ $incident->place }}" /></div>@endif
            </section>
            <section class="sheet px-4 py-4">
                <h2 class="mb-2 font-semibold">Fichiers</h2>
                <ul class="space-y-2 text-sm">@forelse ($attachments as $file)<li><a href="{{ route('attachment', $file) }}" target="_blank" rel="noopener" class="flex items-center gap-2 underline-offset-4 hover:underline">@if (str_starts_with($file->mime, 'image/'))<img src="{{ route('attachment', $file) }}" alt="" loading="lazy" class="size-12 rounded-sm border border-line object-cover">@else<flux:icon.document-text class="size-6 text-soft" />@endif<span class="min-w-0 truncate">{{ $file->name }}</span></a></li>@empty<li class="text-soft">Aucun fichier.</li>@endforelse</ul>
            </section>
        </div>
    </div>
</x-page>
