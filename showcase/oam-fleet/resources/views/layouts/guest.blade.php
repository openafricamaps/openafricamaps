<!DOCTYPE html>
<html lang="fr">
<head>
    @include('layouts.head')
</head>
<body class="flex min-h-dvh flex-col items-center justify-center gap-6 bg-zinc-50 px-4 py-10 antialiased dark:bg-zinc-900">
    <flux:brand href="/" name="OAM-Fleet" class="me-0!"><x-slot:logo><x-logo class="size-6" /></x-slot:logo></flux:brand>
    <flux:card role="main" class="w-full max-w-md">{{ $slot }}</flux:card>
    <flux:text size="sm" class="text-center">Cartes et trajets par OpenAfricaMaps, sur les données d’OpenStreetMap.</flux:text>
    @fluxScripts(['nonce' => \Illuminate\Support\Facades\Vite::cspNonce()])
</body>
</html>
