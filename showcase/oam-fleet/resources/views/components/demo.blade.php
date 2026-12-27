{{-- Dans une organisation de démonstration, le bandeau le dit déjà pour tout. --}}
@if (! auth()->user()?->organization->is_demo)<span class="rounded-sm border border-line-strong px-1.5 text-xs text-soft">Démo</span>@endif
