<!DOCTYPE html>
<html lang="fr">
<head>
    @include('layouts.head')
</head>
<body class="min-h-dvh">
    <div class="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)]">
        {{-- Une journée de flotte sur le papier du chronotachygraphe. --}}
        <div class="desk dark relative hidden flex-col justify-between overflow-hidden p-10 text-ink lg:flex">
            <p class="flex items-center gap-3 text-lg font-semibold"><x-logo class="size-10" /> OAM-Fleet</p>
            <div>
                <p class="max-w-[22ch] text-4xl leading-[1.15] font-semibold text-balance">La journée de chaque véhicule, heure par heure.</p>
                <div class="mt-10 space-y-3" aria-hidden="true">
                    @foreach ([[[24, 9], [37, 14], [58, 6], [70, 11]], [[21, 22], [52, 17]], [[30, 5], [40, 4], [49, 8], [63, 3], [72, 6]], [[26, 31], [66, 9]]] as $row)
                        <div class="paper h-7">@foreach ($row as [$from, $wide])<i class="drive inset-y-1.5" style="left:{{ $from }}%;width:{{ $wide }}%"></i>@endforeach</div>
                    @endforeach
                    <p class="reading flex justify-between text-soft"><span>00 h</span><span>06 h</span><span>12 h</span><span>18 h</span><span>24 h</span></p>
                </div>
            </div>
            <p class="text-sm text-soft">Cartes et trajets par OpenAfricaMaps, sur les données d’OpenStreetMap.</p>
        </div>
        <main class="flex flex-col justify-center bg-surface px-5 py-10 sm:px-12">
            <p class="mb-8 flex items-center gap-3 text-lg font-semibold lg:hidden"><x-logo class="size-9" /> OAM-Fleet</p>
            <div class="mx-auto w-full max-w-sm lg:mx-0">{{ $slot }}</div>
        </main>
    </div>
    @fluxScripts(['nonce' => \Illuminate\Support\Facades\Vite::cspNonce()])
</body>
</html>
