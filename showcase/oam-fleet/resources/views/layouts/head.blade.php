<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="csrf-token" content="{{ csrf_token() }}">
<meta name="theme-color" content="#07323b">
<title>{{ isset($title) ? "{$title} · OAM-Fleet" : 'OAM-Fleet' }}</title>
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
@vite(['resources/css/app.css', 'resources/js/app.js'])
@fluxAppearance(['nonce' => \Illuminate\Support\Facades\Vite::cspNonce()])
