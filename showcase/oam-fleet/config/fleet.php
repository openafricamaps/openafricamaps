<?php

declare(strict_types=1);

return [
    // OpenAfricaMaps vu par le navigateur. Le serveur utilise OAM_URL, parfois une adresse interne.
    'maps_url' => env('OAM_PUBLIC_URL') ?: env('OAM_URL', 'http://localhost:3005/v1'),

    // L'adresse du temps réel vue par le navigateur. Le serveur, lui, utilise REVERB_HOST.
    'live' => [
        'key' => env('REVERB_APP_KEY'),
        'host' => env('LIVE_HOST', env('REVERB_HOST', 'localhost')),
        'port' => (int) env('LIVE_PORT', env('REVERB_PORT', 4401)),
        'secure' => env('LIVE_SCHEME', env('REVERB_SCHEME', 'http')) === 'https',
    ],

    // La démonstration : refusée en production, sauf demande.
    'demo' => [
        'allowed' => (bool) env('ALLOW_DEMO', env('APP_ENV') !== 'production'),
        'password' => env('SEED_PASSWORD', 'flotte-demo-2026'),
    ],
];
