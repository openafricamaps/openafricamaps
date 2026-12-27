<?php

declare(strict_types=1);

namespace App\Fleet\Zones;

use App\Enums\AlertType;
use App\Fleet\Alerts\AlertBook;
use App\Fleet\Fix;
use App\Models\Alert;
use App\Models\Casts\Point;
use App\Models\Vehicle;
use App\Models\Zone;
use Illuminate\Support\Facades\DB;

/**
 * Suit un véhicule d'une zone à l'autre.
 *
 * Le calcul se fait dans PostGIS, pas avec `Oam::geofence()` : il faut la
 * distance au bord pour ignorer le bruit du GPS, et répondre sans réseau.
 */
final readonly class ZoneWatch
{
    public function __construct(private AlertBook $alerts) {}

    /**
     * @param  non-empty-list<Fix>  $fixes  Dans l'ordre du temps.
     * @return list<Alert|null>
     */
    public function follow(Vehicle $vehicle, array $fixes): array
    {
        $zones = Zone::query()
            ->where('organization_id', $vehicle->organization_id)
            ->where(fn ($query) => $query
                ->whereDoesntHave('vehicles')
                ->orWhereHas('vehicles', fn ($chosen) => $chosen->whereKey($vehicle->id)))
            ->get()->keyBy('id');
        if ($zones->isEmpty()) {
            return [];
        }

        /** @var array<string, bool> $known */
        $known = DB::table('zone_presences')->where('vehicle_id', $vehicle->id)->pluck('inside', 'zone_id')->all();
        $raised = [];
        $changed = [];
        foreach ($this->edges($zones->modelKeys(), $fixes) as $row) {
            $fix = $fixes[$row->fix];
            $before = $known[$row->zone_id] ?? null;
            $inside = ZoneGate::isInside((float) $row->edge, $before, $fix->accuracy);
            if ($inside === $before) {
                continue;
            }
            $known[$row->zone_id] = $inside;
            $changed[$row->zone_id] = [
                'zone_id' => $row->zone_id, 'vehicle_id' => $vehicle->id, 'organization_id' => $vehicle->organization_id,
                'inside' => $inside, 'since' => $fix->at,
            ];
            $zone = $zones[$row->zone_id];
            // La première position ne dit pas quand il est entré : on note, sans alerter.
            if ($before === null || ! ($inside ? $zone->alert_on_enter : $zone->alert_on_exit)) {
                continue;
            }
            $raised[] = $this->alerts->raise(
                $vehicle, $inside ? AlertType::ZoneEnter : AlertType::ZoneExit,
                ($inside ? 'Entrée : ' : 'Sortie : ').$zone->name, $fix->at,
                "{$zone->id}:{$fix->at->getTimestamp()}", $fix->point, $zone,
            );
        }
        DB::table('zone_presences')->upsert(array_values($changed), ['zone_id', 'vehicle_id'], ['inside', 'since']);

        return $raised;
    }

    /**
     * Mètres jusqu'au bord de chaque zone, négatifs à l'intérieur.
     *
     * @param  array<int, string>  $zones
     * @param  non-empty-list<Fix>  $fixes
     * @return array<int, object{fix: int, zone_id: string, edge: string}>
     */
    private function edges(array $zones, array $fixes): array
    {
        $points = json_encode(array_map(static fn (Fix $fix): string => Point::ewkt($fix->point), $fixes), JSON_THROW_ON_ERROR);

        return DB::select(<<<'SQL'
            select (p.n - 1)::int as fix, z.id as zone_id,
                case when z.shape = 'circle'
                    then ST_Distance(z.center::geography, p.at::geography) - z.radius_m
                    else ST_Distance(ST_Boundary(z.area)::geography, p.at::geography)
                        * case when ST_Covers(z.area, p.at) then -1 else 1 end
                end as edge
            from (select value::geometry as at, n from jsonb_array_elements_text(?::jsonb) with ordinality as list (value, n)) p
            cross join zones z
            where z.id = any (?::uuid[])
            order by p.n
            SQL, [$points, '{'.implode(',', $zones).'}']);
    }
}
