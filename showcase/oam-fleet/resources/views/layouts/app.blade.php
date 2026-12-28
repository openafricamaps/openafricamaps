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
<body class="min-h-dvh bg-white antialiased dark:bg-zinc-800">
    <flux:button href="#contenu" variant="primary" class="not-focus:sr-only! focus:fixed! focus:start-3 focus:top-3 focus:z-50">Aller au contenu</flux:button>

    <flux:sidebar sticky collapsible class="border-e border-zinc-200 bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900">
        <flux:sidebar.header>
            <flux:sidebar.brand :href="route('live')" :name="$here->name" wire:navigate><x-slot:logo><x-logo class="size-6" /></x-slot:logo></flux:sidebar.brand>
            <flux:sidebar.collapse class="in-data-flux-sidebar-on-desktop:not-in-data-flux-sidebar-collapsed-desktop:-me-2" />
        </flux:sidebar.header>

        @if ($here->is_demo)
            <flux:callout icon="beaker" class="in-data-flux-sidebar-collapsed-desktop:hidden" heading="Démonstration" text="Véhicules, personnes et trajets sont inventés." />
        @endif

        <flux:sidebar.nav>
            <flux:sidebar.item icon="map" :href="route('live')" :current="request()->routeIs('live')" wire:navigate>En direct</flux:sidebar.item>
            <flux:sidebar.item icon="clock" :href="route('history')" :current="request()->routeIs('history')" wire:navigate>Historique</flux:sidebar.item>
            <flux:sidebar.item icon="bell-alert" :href="route('alerts')" :current="request()->routeIs('alerts')" wire:navigate badge:color="red" badge:x-data badge:x-cloak badge:x-show="$store.open.alerts > 0">
                Alertes
                <x-slot:badge><span x-text="$store.open.alerts"></span><span class="sr-only"> à traiter</span></x-slot:badge>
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
                <div class="px-2 py-1.5">
                    <flux:heading>{{ $me->name }}</flux:heading>
                    <flux:text>{{ $me->role->label() }}</flux:text>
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

    <flux:header class="border-b border-zinc-200 bg-zinc-50 lg:hidden dark:border-zinc-700 dark:bg-zinc-900">
        <flux:sidebar.toggle icon="bars-2" inset="left" />
        <flux:brand :href="route('live')" :name="$here->name" wire:navigate class="min-w-0"><x-slot:logo><x-logo class="size-6" /></x-slot:logo></flux:brand>
        @if ($here->is_demo)<flux:badge size="sm">Démo</flux:badge>@endif
        <flux:spacer />
        <flux:navbar>
            <flux:navbar.item icon="bell-alert" :href="route('alerts')" :current="false" wire:navigate aria-label="Alertes" badge:color="red" badge:x-data badge:x-cloak badge:x-show="$store.open.alerts > 0">
                <x-slot:badge><span x-text="$store.open.alerts"></span></x-slot:badge>
            </flux:navbar.item>
        </flux:navbar>
    </flux:header>

    <flux:main id="contenu" role="main" tabindex="-1" class="min-w-0 outline-none">
        {{ $slot }}
    </flux:main>

    @persist('toast')
        <flux:toast position="bottom end" />
    @endpersist
    @fluxScripts(['nonce' => \Illuminate\Support\Facades\Vite::cspNonce()])
</body>
</html>
