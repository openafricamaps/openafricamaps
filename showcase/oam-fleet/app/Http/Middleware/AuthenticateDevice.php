<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Models\Device;
use App\Tenancy\Tenancy;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Un boîtier se présente avec son jeton, et n'agit que pour l'organisation de son véhicule. */
final readonly class AuthenticateDevice
{
    public function __construct(private Tenancy $tenancy) {}

    public function handle(Request $request, Closure $next): Response
    {
        $token = $request->bearerToken();
        $device = $token === null ? null : $this->tenancy->everywhere(fn () => Device::query()
            ->where('token_hash', Device::hash($token))
            ->whereNull('revoked_at')
            ->first());

        if ($device === null) {
            return response()->json(['code' => 'UNKNOWN_DEVICE', 'message' => 'Jeton absent, inconnu ou révoqué.'], 401);
        }
        $request->attributes->set('device', $device);

        return $this->tenancy->as($device->organization_id, fn () => $next($request));
    }
}
