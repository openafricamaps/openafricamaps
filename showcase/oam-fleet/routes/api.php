<?php

declare(strict_types=1);

use App\Http\Controllers\DeviceApiController;
use App\Http\Middleware\AuthenticateDevice;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->middleware(['throttle:devices', AuthenticateDevice::class])->group(function (): void {
    Route::get('device', [DeviceApiController::class, 'show']);
    Route::post('positions', [DeviceApiController::class, 'store']);
});
