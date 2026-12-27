<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Jobs\FinishTrip;
use App\Models\Trip;
use App\Tenancy\Tenancy;
use Illuminate\Console\Command;

final class FinishTrips extends Command
{
    protected $signature = 'fleet:finish-trips {--retry : Reprend ceux des deux derniers jours qu’OpenAfricaMaps n’a pas pu traiter}';

    protected $description = 'Met en file les trajets finis qui attendent leurs lieux et leur tracé';

    public function handle(Tenancy $tenancy): int
    {
        $total = 0;
        $tenancy->everywhere(function () use (&$total): void {
            $trips = Trip::query()->where('is_open', false)->latest('started_at');
            if ($this->option('retry')) {
                $trips->where('matching', 'failed')->where('ended_at', '>', now()->subDays(2));
            } else {
                $trips->where('matching', 'pending');
            }
            // Les plus récents d'abord : ce sont ceux qu'on regarde.
            foreach ($trips->get(['id', 'organization_id', 'matching']) as $trip) {
                $trip->update(['matching' => 'pending']);
                FinishTrip::dispatch($trip->organization_id, $trip->id);
                $total++;
            }
        });
        $this->info("{$total} trajets en file.");

        return self::SUCCESS;
    }
}
