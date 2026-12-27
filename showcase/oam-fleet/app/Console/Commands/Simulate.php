<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Demo\Driving;
use App\Demo\Places;
use App\Models\Device;
use App\Tenancy\Tenancy;
use Carbon\CarbonImmutable;
use Illuminate\Console\Command;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Pool;
use Illuminate\Support\Facades\Http;
use OpenAfricaMaps\Laravel\Exceptions\OamException;
use OpenAfricaMaps\Laravel\OamClient;

/**
 * Joue les boîtiers de la démonstration, de l'extérieur : de vrais trajets
 * d'OpenAfricaMaps, envoyés à l'API avec un jeton, comme un vrai boîtier.
 */
final class Simulate extends Command
{
    protected $signature = 'fleet:simulate
        {--every=4 : Secondes entre deux envois}
        {--minutes=0 : Durée, sans fin par défaut}
        {--cuts : Coupe parfois le réseau d’un boîtier, qui renvoie tout ensuite}
        {--url= : L’adresse de l’API, APP_URL par défaut}';

    protected $description = 'Fait rouler les véhicules simulés';

    private bool $running = true;

    public function handle(Tenancy $tenancy, OamClient $oam): int
    {
        if (! config('fleet.demo.allowed')) {
            $this->error('Le simulateur ne tourne pas en production.');

            return self::FAILURE;
        }
        $every = max(1, (int) $this->option('every'));
        // Sous Windows, « localhost » essaie d'abord IPv6, où « artisan serve » n'écoute pas.
        $url = str_replace('//localhost', '//127.0.0.1', rtrim($this->option('url') ?: config('app.url'), '/')).'/api/v1/positions';
        $until = $this->option('minutes') ? CarbonImmutable::now()->addMinutes((int) $this->option('minutes')) : null;
        $cars = $tenancy->everywhere(fn () => Device::query()->where('is_simulated', true)->whereNull('revoked_at')->with('vehicle.state')->get()
            ->filter(fn (Device $device): bool => $device->vehicle->state !== null && $device->vehicle->archived_at === null)
            ->map(function (Device $device): array {
                // La base ne garde que l'empreinte d'un jeton : le simulateur en prend un neuf.
                $token = $device->renewToken();
                $device->save();

                return ['name' => $device->vehicle->name, 'token' => $token, 'at' => $device->vehicle->state->location, 'driving' => null, 'rest' => 0, 'kept' => [], 'cut' => 0];
            })->values()->all());
        if ($cars === []) {
            $this->warn('Aucun boîtier simulé. Lancez d’abord : php artisan db:seed');

            return self::FAILURE;
        }
        $this->info(count($cars).' véhicules sur la route. Ctrl+C pour arrêter.');
        $this->trap([2, 15], function (): void {
            $this->running = false;
        });

        while ($this->running && ($until === null || CarbonImmutable::now() < $until)) {
            $started = microtime(true);
            $now = CarbonImmutable::now()->startOfSecond();
            $cars = array_map(fn (array $car): array => $this->step($car, $now, $every, $oam), $cars);
            $this->send($cars, $url);
            usleep((int) max(0, ($every - (microtime(true) - $started)) * 1_000_000));
        }

        return self::SUCCESS;
    }

    /**
     * @param  array<string, mixed>  $car
     * @return array<string, mixed>
     */
    private function step(array $car, CarbonImmutable $now, int $every, OamClient $oam): array
    {
        if ($car['driving'] === null && $car['rest'] <= 0) {
            $to = array_rand(array_diff_key(Places::ALL, ['koulikoro' => 0]));
            try {
                $line = $oam->directions($car['at'], Places::ALL[$to], mode: 'driving')->data->routes[0]->geometry['coordinates'];
                $car['driving'] = count($line) > 2 ? new Driving($line, mt_rand(38, 52)) : null;
                $this->line("  {$car['name']} part vers {$to}");
            } catch (OamException $error) {
                $this->warn("  {$car['name']} attend : {$error->getMessage()}");
            }
            $car['rest'] = $car['driving'] === null ? 30 : 0;
        }
        if ($car['driving'] !== null) {
            $car['driving']->advance($every);
            $fix = $car['driving']->fix($now);
            $car['at'] = $fix->point;
            if ($car['driving']->isOver()) {
                $car['driving'] = null;
                $car['rest'] = mt_rand(40, 240);
            }
        } else {
            $car['rest'] -= $every;
            $fix = null;
        }
        $car['kept'][] = [
            'recorded_at' => $now->toIso8601ZuluString(),
            'latitude' => $fix->point->latitude ?? $car['at']->latitude,
            'longitude' => $fix->point->longitude ?? $car['at']->longitude,
            'speed' => $fix->speed ?? 0, 'heading' => $fix?->heading, 'ignition' => $fix !== null, 'accuracy' => $fix->accuracy ?? 8,
        ];
        // Hors réseau, un boîtier garde ses positions et les envoie d'un coup au retour.
        if ($this->option('cuts') && $car['cut'] <= 0 && mt_rand(1, 60) === 1) {
            $car['cut'] = mt_rand(20, 60);
        }
        $car['cut'] -= $every;

        return $car;
    }

    /** @param  array<array-key, array<string, mixed>>  $cars */
    private function send(array &$cars, string $url): void
    {
        $ready = array_filter($cars, static fn (array $car): bool => $car['cut'] <= 0 && $car['kept'] !== []);
        $answers = Http::pool(fn (Pool $pool) => array_map(
            static fn (int|string $index) => $pool->as((string) $index)->timeout(10)->acceptJson()->withToken($cars[$index]['token'])
                ->post($url, ['positions' => array_slice($cars[$index]['kept'], 0, 500)]),
            array_keys($ready),
        ));
        foreach ($answers as $index => $answer) {
            if ($answer instanceof ConnectionException || $answer instanceof \Throwable) {
                $this->warn("  {$cars[$index]['name']} : le serveur ne répond pas, positions gardées.");
            } elseif ($answer->successful()) {
                $cars[$index]['kept'] = array_slice($cars[$index]['kept'], 500);
            } else {
                $this->warn("  {$cars[$index]['name']} : refusé ({$answer->status()}).");
            }
        }
    }
}
