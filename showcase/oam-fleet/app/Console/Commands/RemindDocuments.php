<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Enums\AlertType;
use App\Events\AlertRaised;
use App\Fleet\Alerts\AlertBook;
use App\Models\Document;
use App\Tenancy\Tenancy;
use Carbon\CarbonImmutable;
use Illuminate\Console\Command;

final class RemindDocuments extends Command
{
    /** Jours avant l'échéance. Un rappel manqué est rattrapé par le suivant. */
    private const STEPS = [0, 7, 30];

    protected $signature = 'fleet:remind-documents';

    protected $description = 'Signale les documents qui expirent bientôt ou qui ont expiré';

    public function handle(Tenancy $tenancy, AlertBook $alerts): int
    {
        $tenancy->everywhere(function () use ($alerts): void {
            Document::query()->with(['vehicle', 'organization'])
                ->whereNotNull('expires_on')
                ->where('expires_on', '<=', CarbonImmutable::now()->addDays(31))
                ->whereHas('vehicle', fn ($query) => $query->whereNull('archived_at'))
                ->each(function (Document $document) use ($alerts): void {
                    $today = CarbonImmutable::now($document->organization->timezone)->startOfDay();
                    $days = (int) $today->diffInDays($document->expires_on->shiftTimezone($today->timezone));
                    $step = collect(self::STEPS)->first(fn (int $step): bool => $days <= $step);
                    if ($step === null) {
                        return;
                    }
                    $alert = $alerts->raise(
                        $document->vehicle, AlertType::Document,
                        $document->kind->label().match (true) {
                            $days < 0 => ' : échéance dépassée depuis '.abs($days).' j',
                            $days === 0 => ' : expire aujourd’hui',
                            default => " : expire dans {$days} j",
                        },
                        CarbonImmutable::now(), "{$document->id}:{$document->expires_on->toDateString()}:{$step}",
                        details: ['document' => $document->id],
                    );
                    if ($alert !== null) {
                        rescue(fn () => AlertRaised::dispatch($alert));
                    }
                }, 100);
        });

        return self::SUCCESS;
    }
}
