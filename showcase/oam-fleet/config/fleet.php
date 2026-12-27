<?php

declare(strict_types=1);

return [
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
