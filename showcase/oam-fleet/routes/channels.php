<?php

declare(strict_types=1);

use App\Models\User;
use Illuminate\Support\Facades\Broadcast;

// Le direct d'une organisation, pour ses membres seulement.
Broadcast::channel('organizations.{id}', fn (User $user, string $id): bool => $user->suspended_at === null && $user->organization_id === $id);
