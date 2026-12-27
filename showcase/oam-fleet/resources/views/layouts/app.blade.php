@php
    $me = auth()->user();
    $here = $me->organization;
    $openAlerts = \App\Models\Alert::query()->whereNull('acknowledged_at')->count();
@endphp
<!DOCTYPE html>
<html lang="fr">
<head>
    @include('layouts.head')
    <meta name="open-alerts" content="{{ $openAlerts }}">
    <meta name="timezone" content="{{ $here->timezone }}">
    <meta name="live" content="{{ json_encode(config('fleet.live')) }}">
</head>
<body class="min-h-dvh">
    <a href="#contenu" class="sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-petrol focus:px-4 focus:py-2 focus:text-on-petrol">Aller au contenu</a>

    <flux:sidebar sticky collapsible class="desk dark text-ink">
        <flux:sidebar.header>
            <a href="{{ route('live') }}" wire:navigate class="flex min-w-0 items-center gap-2.5 in-data-flux-sidebar-collapsed-desktop:hidden">
                <x-logo class="size-8 shrink-0" />
                <span class="min-w-0">
                    <span class="block font-semibold">OAM-Fleet</span>
                    <span class="block truncate text-[0.8125rem] text-soft">{{ $here->name }}</span>
                </span>
            </a>
            <flux:sidebar.collapse class="in-data-flux-sidebar-on-desktop:not-in-data-flux-sidebar-collapsed-desktop:-me-2" />
        </flux:sidebar.header>

        @if ($here->is_demo)
            <p class="rounded-md bg-petrol-soft px-3 py-2 text-[0.8125rem] in-data-flux-sidebar-collapsed-desktop:hidden">Démonstration : véhicules, personnes et trajets sont inventés.</p>
        @endif

        <flux:sidebar.nav>
            <flux:sidebar.item icon="map" :href="route('live')" :current="request()->routeIs('live')" wire:navigate>En direct</flux:sidebar.item>
            <flux:sidebar.item icon="clock" :href="route('history')" :current="request()->routeIs('history')" wire:navigate>Historique</flux:sidebar.item>
            <flux:sidebar.item icon="bell-alert" :href="route('alerts')" :current="request()->routeIs('alerts')" wire:navigate>
                <span class="flex items-center gap-2">Alertes <span x-data x-cloak x-show="$store.open.alerts > 0" class="reading rounded-sm bg-lost px-1.5 text-xs font-semibold text-desk-ink"><span x-text="$store.open.alerts"></span><span class="sr-only"> à traiter</span></span></span>
            </flux:sidebar.item>
            <flux:sidebar.item icon="exclamation-triangle" :href="route('incidents')" :current="request()->routeIs('incidents*')" wire:navigate>Incidents</flux:sidebar.item>
            <flux:sidebar.group heading="Flotte" class="mt-3 grid">
                <flux:sidebar.item icon="truck" :href="route('vehicles')" :current="request()->routeIs('vehicles*')" wire:navigate>Véhicules</flux:sidebar.item>
                <flux:sidebar.item icon="identification" :href="route('drivers')" :current="request()->routeIs('drivers')" wire:navigate>Chauffeurs</flux:sidebar.item>
                <flux:sidebar.item icon="square-3-stack-3d" :href="route('zones')" :current="request()->routeIs('zones')" wire:navigate>Zones</flux:sidebar.item>
                <flux:sidebar.item icon="document-text" :href="route('documents')" :current="request()->routeIs('documents')" wire:navigate>Échéances</flux:sidebar.item>
                <flux:sidebar.item icon="chart-bar" :href="route('statistics')" :current="request()->routeIs('statistics')" wire:navigate>Statistiques</flux:sidebar.item>
            </flux:sidebar.group>
            <flux:sidebar.group heading="Organisation" class="mt-3 grid">
                @can('manage-fleet')
                    <flux:sidebar.item icon="signal" :href="route('devices')" :current="request()->routeIs('devices')" wire:navigate>Boîtiers GPS</flux:sidebar.item>
                @endcan
                <flux:sidebar.item icon="users" :href="route('team')" :current="request()->routeIs('team')" wire:navigate>Équipe</flux:sidebar.item>
                @can('manage-organization')
                    <flux:sidebar.item icon="cog-6-tooth" :href="route('organization')" :current="request()->routeIs('organization')" wire:navigate>Réglages</flux:sidebar.item>
                @endcan
                @can('manage-team')
                    <flux:sidebar.item icon="list-bullet" :href="route('journal')" :current="request()->routeIs('journal')" wire:navigate>Journal</flux:sidebar.item>
                @endcan
            </flux:sidebar.group>
        </flux:sidebar.nav>

        <flux:sidebar.spacer />

        <flux:dropdown position="top" align="start">
            <flux:sidebar.profile :name="$me->name" :initials="\App\Support\Say::initials($me->name)" />
            <flux:menu>
                <div class="px-2 py-1.5 text-sm">
                    <p class="font-medium text-zinc-800 dark:text-white">{{ $me->name }}</p>
                    <p class="text-zinc-500 dark:text-white/70">{{ $me->role->label() }}</p>
                </div>
                <flux:menu.separator />
                <flux:menu.item icon="user" :href="route('profile')" wire:navigate>Mon compte</flux:menu.item>
                <flux:menu.item icon="moon" x-data x-on:click="$flux.dark = ! $flux.dark"><span x-text="$flux.dark ? 'Passer en clair' : 'Passer en sombre'">Changer de thème</span></flux:menu.item>
                <flux:menu.separator />
                <form method="POST" action="{{ route('logout') }}">
                    @csrf
                    <flux:menu.item as="button" type="submit" icon="arrow-right-start-on-rectangle">Se déconnecter</flux:menu.item>
                </form>
            </flux:menu>
        </flux:dropdown>
    </flux:sidebar>

    <flux:header class="desk dark h-14 text-ink lg:hidden">
        <flux:sidebar.toggle icon="bars-2" inset="left" aria-label="Ouvrir le menu" />
        <x-logo class="size-7 shrink-0" />
        <span class="ms-2.5 min-w-0 truncate"><span class="font-semibold">{{ $here->name }}</span>@if ($here->is_demo)<span class="ms-1.5 text-[0.8125rem] text-soft">Démo</span>@endif</span>
        <flux:spacer />
        <a href="{{ route('alerts') }}" wire:navigate class="relative grid size-11 place-items-center rounded-md" aria-label="Alertes">
            <flux:icon.bell-alert class="size-6" />
            <span x-data x-cloak x-show="$store.open.alerts > 0" class="reading absolute end-1 top-1 rounded-sm bg-lost px-1 text-xs font-semibold text-desk-ink" x-text="$store.open.alerts"></span>
        </a>
    </flux:header>

    <main id="contenu" tabindex="-1" class="min-w-0 outline-none [grid-area:main]" data-flux-main>
        {{ $slot }}
    </main>

    @persist('toast')
        <flux:toast position="bottom end" />
    @endpersist
    @fluxScripts(['nonce' => \Illuminate\Support\Facades\Vite::cspNonce()])
</body>
</html>
