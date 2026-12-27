<?php

declare(strict_types=1);

namespace App\Events;

use App\Fleet\Map\VehicleCard;
use App\Models\Vehicle;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;

final readonly class VehicleMoved implements ShouldBroadcastNow
{
    use Dispatchable;

    public function __construct(private Vehicle $vehicle) {}

    public function broadcastOn(): PrivateChannel
    {
        return new PrivateChannel("organizations.{$this->vehicle->organization_id}");
    }

    public function broadcastAs(): string
    {
        return 'vehicle.moved';
    }

    /** @return array<string, mixed> */
    public function broadcastWith(): array
    {
        return VehicleCard::of($this->vehicle->loadMissing('assignment.driver'));
    }
}
