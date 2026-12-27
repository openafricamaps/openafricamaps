<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Fleet\Intake\PositionIntake;
use App\Http\Requests\StorePositionsRequest;
use App\Models\Device;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** L'entrée des boîtiers GPS. */
final class DeviceApiController
{
    /** Pour essayer un jeton à l'installation du boîtier. */
    public function show(Request $request): JsonResponse
    {
        $device = self::device($request);

        return response()->json([
            'device' => $device->name,
            'vehicle' => $device->vehicle->only(['name', 'plate']),
            'last_seen_at' => $device->last_seen_at?->toIso8601ZuluString(),
        ]);
    }

    public function store(StorePositionsRequest $request, PositionIntake $intake): JsonResponse
    {
        $result = $intake->receive(self::device($request), $request->validated('positions'));

        return response()->json([
            'stored' => $result->stored,
            'duplicates' => $result->duplicates,
            'rejected' => $result->rejected,
        ], 202);
    }

    private static function device(Request $request): Device
    {
        return $request->attributes->get('device');
    }
}
