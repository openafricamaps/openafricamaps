<!DOCTYPE html>
<html lang="fr">
<head>
    @include('layouts.head')
</head>
<body class="flex min-h-dvh items-center justify-center bg-zinc-50 px-4 antialiased dark:bg-zinc-900">
    <flux:card role="main" class="w-full max-w-md space-y-6">
        <flux:brand href="/" name="OAM-Fleet"><x-slot:logo><x-logo class="size-6" /></x-slot:logo></flux:brand>
        <div>
            <flux:badge size="sm">{{ $code }}</flux:badge>
            <flux:heading size="xl" level="1" class="mt-3">{{ $title }}</flux:heading>
            <flux:text class="mt-1">{{ $text }}</flux:text>
        </div>
        <flux:button href="/" variant="primary">Revenir à l’accueil</flux:button>
    </flux:card>
    @fluxScripts(['nonce' => \Illuminate\Support\Facades\Vite::cspNonce()])
</body>
</html>
