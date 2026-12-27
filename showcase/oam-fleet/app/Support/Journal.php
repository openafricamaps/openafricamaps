<?php

declare(strict_types=1);

namespace App\Support;

use App\Models\AuditLog;
use Illuminate\Support\Facades\Auth;

/** Qui a changé quoi. Jamais de jeton ni de mot de passe dans `$details`. */
final class Journal
{
    /** @param  array<string, mixed>  $details */
    public static function write(string $action, ?string $subject = null, array $details = []): void
    {
        $user = Auth::user();
        AuditLog::query()->create([
            'user_id' => $user?->id,
            'user_name' => $user->name ?? 'Système',
            'action' => $action,
            'subject' => $subject === null ? null : mb_strimwidth($subject, 0, 160, '…'),
            'details' => $details ?: null,
            'ip' => request()->ip(),
        ]);
    }
}
