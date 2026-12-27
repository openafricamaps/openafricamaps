<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Models\Organization;
use App\Support\Partitions;
use Carbon\CarbonImmutable;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

final class KeepPositions extends Command
{
    protected $signature = 'fleet:keep-positions';

    protected $description = 'Prépare les mois à venir et efface les positions trop anciennes';

    public function handle(): int
    {
        $now = CarbonImmutable::now();
        foreach ([-1, 0, 1, 2] as $offset) {
            Partitions::ensure($now->startOfMonth()->addMonths($offset));
        }

        $longest = (int) Organization::query()->max('retention_days');
        foreach ($longest === 0 ? [] : Partitions::months() as $name => $month) {
            if ($month->addMonth() < $now->subDays($longest)) {
                DB::statement("drop table {$name}");
                $this->line("{$name} effacée.");
            }
        }
        foreach (Organization::query()->where('retention_days', '<', $longest)->get() as $organization) {
            DB::table('positions')
                ->where('organization_id', $organization->id)
                ->where('recorded_at', '<', $now->subDays($organization->retention_days))
                ->delete();
        }
        $this->info('Positions à jour.');

        return self::SUCCESS;
    }
}
