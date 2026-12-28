{{-- Dans une organisation de démonstration, le bandeau le dit déjà pour tout. --}}
@if (! auth()->user()?->organization->is_demo)<flux:badge size="sm" inset="top bottom">Démo</flux:badge>@endif
