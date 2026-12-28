<x-page title="Journal" lead="Qui a changé quoi. Personne ne peut le modifier.">
    <flux:select wire:model.live="userId" aria-label="Personne" class="mb-4 sm:w-64!"><flux:select.option value="">Tout le monde</flux:select.option>@foreach ($people as $person)<flux:select.option value="{{ $person->id }}">{{ $person->name }}</flux:select.option>@endforeach</flux:select>
    <flux:card>
        @if ($entries->isEmpty())
            <x-empty icon="list-bullet" title="Rien pour l’instant">Les connexions et les changements s’écrivent ici.</x-empty>
        @else
            <flux:table bleed :paginate="$entries->hasPages() ? $entries : null">
                <flux:table.columns>
                    <flux:table.column class="hidden sm:table-cell">Quand</flux:table.column>
                    <flux:table.column class="hidden sm:table-cell">Qui</flux:table.column>
                    <flux:table.column class="max-sm:ps-6!">Quoi</flux:table.column>
                </flux:table.columns>
                <flux:table.rows>
                    @foreach ($entries as $entry)
                        <flux:table.row :key="$entry->id">
                            <flux:table.cell class="hidden sm:table-cell">{{ ucfirst(\App\Support\Say::moment($entry->created_at)) }}</flux:table.cell>
                            <flux:table.cell variant="strong" class="hidden sm:table-cell">{{ $entry->user_name }}</flux:table.cell>
                            <flux:table.cell class="min-w-64 whitespace-normal max-sm:ps-6!"><flux:text class="sm:hidden">{{ ucfirst(\App\Support\Say::moment($entry->created_at)) }}, {{ $entry->user_name }}</flux:text>{{ $entry->says() }}{{ $entry->subject ? " : {$entry->subject}" : '' }}@if ($entry->details) ({{ collect($entry->details)->map(fn ($value, $key) => "{$key} : ".(is_array($value) ? implode(', ', $value) : $value))->implode(', ') }})@endif</flux:table.cell>
                        </flux:table.row>
                    @endforeach
                </flux:table.rows>
            </flux:table>
        @endif
    </flux:card>
</x-page>
