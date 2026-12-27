<?php

declare(strict_types=1);

namespace App\Events;

use App\Models\Alert;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;

final readonly class AlertRaised implements ShouldBroadcastNow
{
    use Dispatchable;

    public function __construct(private Alert $alert) {}

    public function broadcastOn(): PrivateChannel
    {
        return new PrivateChannel("organizations.{$this->alert->organization_id}");
    }

    public function broadcastAs(): string
    {
        return 'alert.raised';
    }

    /** @return array<string, mixed> */
    public function broadcastWith(): array
    {
        return $this->alert->card();
    }
}
