<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Vite;
use Symfony\Component\HttpFoundation\Response;

final class SecurityHeaders
{
    public function handle(Request $request, Closure $next): Response
    {
        $nonce = Vite::useCspNonce();
        $response = $next($request);
        $response->headers->set('X-Content-Type-Options', 'nosniff');
        $response->headers->set('X-Frame-Options', 'DENY');
        $response->headers->set('Referrer-Policy', 'strict-origin-when-cross-origin');
        $response->headers->set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self), payment=()');
        if ($request->isSecure()) {
            $response->headers->set('Strict-Transport-Security', 'max-age=31536000');
        }
        // En développement, Vite sert ses fichiers depuis une autre adresse.
        if (! Vite::isRunningHot()) {
            $response->headers->set('Content-Security-Policy', $this->policy($nonce));
        }

        return $response;
    }

    /** `unsafe-eval` : Alpine, que Livewire et Flux utilisent, calcule ses expressions ainsi. */
    private function policy(string $nonce): string
    {
        $maps = $this->origin((string) (config('openafricamaps.public_url') ?: config('openafricamaps.url')));
        $live = config('fleet.live');
        $live = ($live['secure'] ? 'wss' : 'ws')."://{$live['host']}:{$live['port']}";

        return implode('; ', [
            "default-src 'self'",
            "script-src 'self' 'nonce-{$nonce}' 'unsafe-eval'",
            "style-src 'self' 'unsafe-inline'",
            "img-src 'self' data: blob: {$maps}",
            "font-src 'self'",
            "connect-src 'self' {$maps} {$live}",
            'worker-src blob:',
            "object-src 'none'",
            "base-uri 'self'",
            "form-action 'self'",
            "frame-ancestors 'none'",
        ]);
    }

    private function origin(string $url): string
    {
        $parts = parse_url($url);

        return $parts['scheme'].'://'.$parts['host'].(isset($parts['port']) ? ":{$parts['port']}" : '');
    }
}
