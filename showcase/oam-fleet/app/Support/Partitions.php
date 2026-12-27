<?php

declare(strict_types=1);

namespace App\Support;

use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/** Les partitions mensuelles de `positions`. */
final class Partitions
{
    public static function ensure(CarbonImmutable $month): bool
    {
        $start = $month->utc()->startOfMonth();
        $name = 'positions_'.$start->format('Y_m');
        if (DB::scalar('select to_regclass(?) is not null', [$name])) {
            return false;
        }
        $end = $start->addMonth();
        DB::transaction(function () use ($name, $start, $end): void {
            DB::statement("create table {$name} (like positions including defaults including constraints)");
            // Un boîtier a pu écrire dans ce mois avant que sa partition existe.
            DB::statement("with late as (delete from positions_default where recorded_at >= '{$start}' and recorded_at < '{$end}' returning *) insert into {$name} select * from late");
            DB::statement("alter table positions attach partition {$name} for values from ('{$start}') to ('{$end}')");
        });

        return true;
    }

    /** @return array<string, CarbonImmutable> Nom et premier jour. */
    public static function months(): array
    {
        $months = [];
        foreach (DB::select("select inhrelid::regclass::text as name from pg_inherits where inhparent = 'positions'::regclass") as $row) {
            if (preg_match('/^positions_(\d{4})_(\d{2})$/', $row->name, $parts)) {
                $months[$row->name] = CarbonImmutable::create((int) $parts[1], (int) $parts[2], 1, timezone: 'UTC');
            }
        }

        return $months;
    }
}
