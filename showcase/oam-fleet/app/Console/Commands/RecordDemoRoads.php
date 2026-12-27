<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Demo\Roads;
use Illuminate\Console\Command;
use OpenAfricaMaps\Laravel\OamClient;

final class RecordDemoRoads extends Command
{
    protected $signature = 'fleet:record-demo-roads';

    protected $description = 'Redemande à OpenAfricaMaps les trajets de la démonstration';

    public function handle(OamClient $oam): int
    {
        $this->info(Roads::record($oam).' trajets enregistrés.');

        return self::SUCCESS;
    }
}
