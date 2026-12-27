<?php

declare(strict_types=1);

namespace App\Jobs;

use App\Fleet\Map\Atlas;
use App\Fleet\Trips\RoadMatcher;
use App\Models\Trip;
use App\Tenancy\Tenancy;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

/** Un trajet fini reçoit des noms de lieux et un tracé sur les routes. Sans OpenAfricaMaps, il reste lisible. */
final class FinishTrip implements ShouldQueue
{
    use Queueable;

    public int $tries = 2;

    public function __construct(private readonly string $organizationId, private readonly string $tripId) {}

    public function handle(Tenancy $tenancy, Atlas $atlas, RoadMatcher $matcher): void
    {
        $tenancy->as($this->organizationId, function () use ($atlas, $matcher): void {
            $trip = Trip::query()->with('vehicle')->find($this->tripId);
            if ($trip === null || $trip->matching !== 'pending') {
                return;
            }
            $trip->update([
                'start_place' => $trip->start_place ?? $atlas->describe($trip->start_location),
                'end_place' => $atlas->describe($trip->end_location),
            ]);
            $matcher->match($trip);
        });
    }
}
