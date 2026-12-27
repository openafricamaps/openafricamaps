<?php

declare(strict_types=1);

namespace App\Fleet\Map;

use App\Fleet\Geo;
use App\Models\Vehicle;
use App\Models\VehicleState;
use Illuminate\Support\Str;
use OpenAfricaMaps\Laravel\Coordinate;
use OpenAfricaMaps\Laravel\Data\Locality;
use OpenAfricaMaps\Laravel\OamClient;

/** Chercher un lieu, un quartier, un véhicule proche ou ce qu'on atteint en un temps donné. */
final readonly class Places
{
    private const REGION_KM = 50;

    public function __construct(private OamClient $oam) {}

    /** Le milieu de la flotte : les suggestions viennent de là où elle travaille. */
    public function around(): ?Coordinate
    {
        return VehicleState::query()->latest('recorded_at')->first()?->location;
    }

    /**
     * Le service préfère un nom bien écrit à un lieu proche : « aéroport »,
     * cherché à Bamako, donne d'abord Kidal. On demande donc plus de réponses,
     * et celles de la région de la flotte passent devant.
     *
     * @return list<array{name: string, detail: string, latitude: float, longitude: float}>
     */
    public function suggest(string $words): array
    {
        $at = $this->around();
        $near = $others = [];
        foreach ($this->oam->autocomplete($words, lang: 'fr', at: $at, limit: 20)->data as $place) {
            if ($place->location === null) {
                continue;
            }
            // Le service ne dit pas la ville : la distance évite de prendre un homonyme.
            $far = $at === null ? null : (int) round(Geo::meters($at, $place->location) / 1000);
            $one = [
                'name' => $place->name,
                'detail' => trim(match ($place->type) {
                    'locality' => 'Quartier ou localité',
                    'area' => 'Région ou commune',
                    default => 'Lieu',
                }.($far === null ? '' : ($far < 1 ? ', à moins de 1 km de la flotte' : ", à {$far} km de la flotte"))),
                'latitude' => $place->location->latitude,
                'longitude' => $place->location->longitude,
            ];
            if ($far !== null && $far <= self::REGION_KM) {
                $near[] = $one;
            } else {
                $others[] = $one;
            }
        }

        return array_slice([...$near, ...$others], 0, 8);
    }

    /**
     * Les quartiers qui ont un contour. La recherche du service est large et
     * triée par nom : on remet les noms exacts et proches devant.
     *
     * @return list<array{id: string, name: string, detail: string}>
     */
    public function quarters(string $words): array
    {
        $at = $this->around();
        $asked = Str::slug($words);
        $found = [];
        foreach ($this->localities($words) as $locality) {
            if ($locality->location === null || $locality->boundary === null) {
                continue;
            }
            $name = Str::slug($locality->name);
            $far = $at === null ? 0 : Geo::meters($at, $locality->location) / 1000;
            $found[] = [
                'rank' => match (true) {
                    $name === $asked => 0,
                    str_starts_with($name, $asked) => 1,
                    str_contains($name, $asked) => 2,
                    default => 3,
                } * 100_000 + $far,
                'id' => $locality->id,
                'name' => $locality->name,
                'detail' => ($at === null ? '' : 'à '.max(1, (int) round($far)).' km de la flotte, ').($locality->boundaryIsApproximate ? 'contour approximatif' : 'contour relevé'),
            ];
        }
        usort($found, static fn (array $a, array $b): int => $a['rank'] <=> $b['rank']);

        return array_map(static fn (array $one): array => array_diff_key($one, ['rank' => 0]), array_slice($found, 0, 8));
    }

    /** @return array<string, mixed>|null Le contour, en GeoJSON. */
    public function quarter(string $id, string $name): ?array
    {
        foreach ($this->localities($name) as $locality) {
            if ($locality->id === $id) {
                return $locality->boundary;
            }
        }

        return null;
    }

    /** @return iterable<Locality> */
    private function localities(string $words): iterable
    {
        return $this->oam->localities(q: $words, geometry: true, limit: 50)->data;
    }

    /** @return array<string, mixed>|null Ce qu'on atteint en `$minutes`, en GeoJSON. */
    public function reach(Coordinate $from, int $minutes): ?array
    {
        return $this->oam->isochrone($from, [$minutes], 'driving')->data->features[0]->geometry ?? null;
    }

    /**
     * Les véhicules les plus proches par la route, le plus rapide d'abord.
     *
     * @return list<array{id: string, seconds: int, meters: int}>
     */
    public function nearestVehicles(Coordinate $place): array
    {
        $vehicles = Vehicle::query()->active()->has('state')->with(['state', 'organization'])->get()
            ->reject(fn (Vehicle $vehicle): bool => Presence::of($vehicle->state, $vehicle->organization->silence_minutes) === Presence::Silent)
            // La matrice prend vingt-cinq départs : les plus proches à vol d'oiseau suffisent.
            ->sortBy(fn (Vehicle $vehicle): float => Geo::meters($vehicle->state->location, $place))
            ->take(25)->values();
        if ($vehicles->isEmpty()) {
            return [];
        }
        $matrix = $this->oam->matrix($vehicles->map(fn (Vehicle $vehicle) => $vehicle->state->location)->all(), [$place], 'driving')->data;
        $near = [];
        foreach ($vehicles as $index => $vehicle) {
            $seconds = $matrix->durations[$index][0] ?? null;
            if ($seconds !== null) {
                $near[] = ['id' => $vehicle->id, 'seconds' => (int) $seconds, 'meters' => (int) $matrix->distances[$index][0]];
            }
        }
        usort($near, static fn (array $a, array $b): int => $a['seconds'] <=> $b['seconds']);

        return $near;
    }
}
