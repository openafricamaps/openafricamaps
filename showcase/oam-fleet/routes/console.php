<?php

declare(strict_types=1);

use Illuminate\Support\Facades\Schedule;

Schedule::command('fleet:check-silence')->everyMinute()->withoutOverlapping();
Schedule::command('fleet:close-trips')->everyFiveMinutes()->withoutOverlapping();
// OpenAfricaMaps ne répondait pas : on redemande plus tard.
Schedule::command('fleet:finish-trips --retry')->hourlyAt(35)->withoutOverlapping();
Schedule::command('fleet:remind-documents')->hourlyAt(5)->withoutOverlapping();
Schedule::command('fleet:keep-positions')->dailyAt('02:30');
