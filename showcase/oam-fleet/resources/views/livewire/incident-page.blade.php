@php use App\Enums\IncidentStatus; use App\Support\Say; @endphp
<x-page :title="$incident->title" :back="route('incidents')" backLabel="Incidents">
    <x-slot:meta>
        <flux:text>N° {{ $incident->number }}, {{ $incident->kind->label() }}</flux:text>
        <x-severity :severity="$incident->severity" />
        @if ($incident->is_demo)<x-demo />@endif
    </x-slot:meta>
    <div class="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <flux:card class="order-2 space-y-6 lg:order-1">
            <flux:heading size="lg" level="2">Suivi</flux:heading>
            <div>
                <flux:heading>{{ $incident->reporter?->name ?? 'Déclaration' }}</flux:heading>
                <flux:text size="sm">Déclaré {{ Say::moment($incident->created_at) }}</flux:text>
                @if ($incident->description)<flux:text variant="strong" class="mt-2 whitespace-pre-line">{{ $incident->description }}</flux:text>@endif
            </div>
            @foreach ($notes as $note)
                <flux:separator variant="subtle" />
                <div wire:key="{{ $note->id }}">
                    <flux:heading>{{ $note->user_name }}</flux:heading>
                    <flux:text size="sm">{{ ucfirst(Say::moment($note->created_at)) }}</flux:text>
                    @if ($note->status)
                        @php $moved = $note->status instanceof IncidentStatus ? $note->status : IncidentStatus::from($note->status); @endphp
                        <flux:badge size="sm" :color="$moved->color()" class="mt-2">Passe à « {{ $moved->label() }} »</flux:badge>
                    @endif
                    @if ($note->body)<flux:text variant="strong" class="mt-2 whitespace-pre-line">{{ $note->body }}</flux:text>@endif
                </div>
            @endforeach
            @can('manage-incidents')
                <flux:separator />
                <form wire:submit="note" class="space-y-6"><flux:textarea wire:model="body" label="Ajouter une note" rows="3" placeholder="Le dépanneur arrive vers 16 h." /><x-files :files="$files" /><flux:button type="submit" variant="primary">Ajouter</flux:button></form>
            @endcan
        </flux:card>
        <div class="order-1 space-y-6 lg:order-2">
            <x-section title="État">
                <flux:radio.group variant="segmented" aria-label="État" x-on:change="$wire.move($el.value)" :disabled="auth()->user()->cannot('manage-incidents')">
                    @foreach (IncidentStatus::cases() as $case)<flux:radio value="{{ $case->value }}" :checked="$incident->status === $case">{{ $case->label() }}</flux:radio>@endforeach
                </flux:radio.group>
            </x-section>
            <x-section title="Détails">
                <flux:item.group>
                    <flux:item><flux:item.media><flux:icon.clock class="size-5 text-zinc-400" /></flux:item.media><flux:item.heading>{{ ucfirst(Say::moment($incident->occurred_at)) }}</flux:item.heading><flux:item.subheading>Quand</flux:item.subheading></flux:item>
                    <flux:item><flux:item.media><flux:icon.truck class="size-5 text-zinc-400" /></flux:item.media><flux:item.heading><flux:link :href="route('vehicles.show', $incident->vehicle_id)" wire:navigate :accent="false">{{ $incident->vehicle->name }}</flux:link></flux:item.heading><flux:item.subheading>{{ $incident->vehicle->plate }}</flux:item.subheading></flux:item>
                    <flux:item><flux:item.media><flux:icon.identification class="size-5 text-zinc-400" /></flux:item.media><flux:item.heading>{{ $incident->driver?->name ?? 'Personne d’affecté' }}</flux:item.heading><flux:item.subheading>Au volant</flux:item.subheading></flux:item>
                    <flux:item><flux:item.media><flux:icon.map-pin class="size-5 text-zinc-400" /></flux:item.media><flux:item.heading>{{ $incident->place ?? ($incident->location ? 'Lieu sans nom' : 'Lieu non noté') }}</flux:item.heading><flux:item.subheading>Où</flux:item.subheading></flux:item>
                </flux:item.group>
                @if ($incident->location)<flux:card class="mt-3 h-56 overflow-hidden p-0!" wire:ignore><x-oam-map lang="fr" :center="$incident->location" :zoom="15" :markers="[['at' => $incident->location, 'label' => $incident->kind->label(), 'color' => '#b23a22', 'id' => 'incident']]" label="Lieu de l’incident : {{ $incident->place }}" /></flux:card>@endif
            </x-section>
            <x-section title="Fichiers">
                @if ($attachments->isEmpty())<flux:card size="sm"><flux:text>Aucun fichier.</flux:text></flux:card>
                @else
                    <flux:item.group>
                        @foreach ($attachments as $file)
                            <flux:item wire:key="{{ $file->id }}">
                                <flux:item.media>@if (str_starts_with($file->mime, 'image/'))<flux:avatar :src="route('attachment', $file)" alt="" loading="lazy" />@else<flux:avatar icon="document-text" icon:variant="outline" />@endif</flux:item.media>
                                <flux:item.heading><flux:link :href="route('attachment', $file)" external rel="noopener" variant="ghost" :accent="false" class="break-all">{{ $file->name }}</flux:link></flux:item.heading>
                            </flux:item>
                        @endforeach
                    </flux:item.group>
                @endif
            </x-section>
        </div>
    </div>
</x-page>
