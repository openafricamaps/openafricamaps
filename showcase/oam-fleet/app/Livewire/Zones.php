<?php

declare(strict_types=1);

namespace App\Livewire;

use App\Enums\Permission;
use App\Fleet\Map\Places;
use App\Fleet\Map\ZoneShape;
use App\Livewire\Concerns\AsksMaps;
use App\Models\Vehicle;
use App\Models\Zone;
use App\Support\Journal;
use Flux\Flux;
use Illuminate\Contracts\View\View;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Livewire\Attributes\Locked;
use Livewire\Attributes\Renderless;
use Livewire\Attributes\Title;
use Livewire\Component;
use OpenAfricaMaps\Laravel\Coordinate;

#[Title('Zones')]
final class Zones extends Component
{
    use AsksMaps;

    /** Au-delà, ce n'est plus une zone à surveiller, et le calcul coûte à chaque position. */
    private const MOST_POINTS = 2000;

    private const LARGEST_KM2 = 50_000;

    #[Locked]
    public ?string $zoneId = null;

    public string $name = '';

    public string $color = 'petrol';

    public bool $alert_on_enter = true;

    public bool $alert_on_exit = true;

    /** @var list<string> Vide : toute la flotte. */
    public array $vehicleIds = [];

    public function start(): void
    {
        $this->authorize(Permission::ManageZones->value);
        $this->reset();
        $this->resetValidation();
    }

    public function edit(string $id): void
    {
        $this->authorize(Permission::ManageZones->value);
        $this->resetValidation();
        $zone = Zone::query()->selectRaw('zones.*, ST_AsGeoJSON(area, 6) as rings')->with('vehicles')->findOrFail($id);
        $this->zoneId = $zone->id;
        $this->fill($zone->only(['name', 'color', 'alert_on_enter', 'alert_on_exit']));
        $this->vehicleIds = $zone->vehicles->modelKeys();
        $this->dispatch('zone-editing', zone: ZoneShape::of($zone));
    }

    /**
     * @param  'circle'|'polygon'|'quarter'|'reach'|'kept'  $way
     * @param  array{latitude: float, longitude: float, radius: int}|null  $circle
     * @param  array<string, mixed>|null  $shape  Du GeoJSON, venu du navigateur : rien n'est cru sans contrôle.
     */
    public function save(string $way, ?array $circle, ?array $shape): void
    {
        $this->authorize(Permission::ManageZones->value);
        $input = $this->validate([
            'name' => ['required', 'string', 'max:60'],
            'color' => ['required', Rule::in(array_keys(ZoneShape::COLORS))],
            'alert_on_enter' => ['boolean'],
            'alert_on_exit' => ['boolean'],
            'vehicleIds' => ['array', 'max:500'],
            'vehicleIds.*' => ['uuid'],
        ], attributes: ['name' => 'nom', 'color' => 'couleur']);
        $vehicles = Vehicle::query()->whereKey($input['vehicleIds'])->pluck('id');
        unset($input['vehicleIds']);

        $zone = $this->zoneId === null ? new Zone : Zone::query()->findOrFail($this->zoneId);
        if ($way !== 'kept') {
            $input = [...$input, ...($way === 'circle' ? $this->circle($circle) : $this->polygon($shape)), 'source' => $way];
        } elseif (! $zone->exists) {
            throw ValidationException::withMessages(['shape' => 'Dessinez d’abord la zone.']);
        }
        DB::transaction(function () use ($zone, $input, $vehicles, $way): void {
            $new = ! $zone->exists;
            $zone->fill($input)->save();
            $zone->vehicles()->syncWithPivotValues($vehicles, ['organization_id' => $zone->organization_id]);
            if (! $new && $way !== 'kept') {
                // Le contour a changé : ce qu'on savait du dedans et du dehors n'est plus vrai.
                DB::table('zone_presences')->where('zone_id', $zone->id)->delete();
            }
        });
        Journal::write($this->zoneId === null ? 'zone.created' : 'zone.updated', $zone->name);
        Flux::toast('Zone enregistrée.', variant: 'success');
        $this->reset();
        $this->dispatch('zones-changed', zones: ZoneShape::all());
    }

    /**
     * @param  array{latitude: float, longitude: float, radius: int}|null  $circle
     * @return array<string, mixed>
     */
    private function circle(?array $circle): array
    {
        $valid = validator($circle ?? [], [
            'latitude' => ['required', 'numeric', 'between:-85,85'],
            'longitude' => ['required', 'numeric', 'between:-180,180'],
            'radius' => ['required', 'integer', 'between:50,50000'],
        ]);
        if ($valid->fails()) {
            throw ValidationException::withMessages(['shape' => 'Le rayon va de 50 m à 50 km, autour d’un point de la carte.']);
        }
        $center = new Coordinate((float) $circle['latitude'], (float) $circle['longitude']);

        return [
            'shape' => 'circle',
            'center' => $center,
            'radius_m' => (int) $circle['radius'],
            'area' => DB::raw(sprintf("ST_Buffer('SRID=4326;POINT(%.7F %.7F)'::geography, %d, 24)::geometry", $center->longitude, $center->latitude, $circle['radius'])),
        ];
    }

    /**
     * @param  array<string, mixed>|null  $shape
     * @return array<string, mixed>
     */
    private function polygon(?array $shape): array
    {
        $json = json_encode($shape);
        $isShape = in_array($shape['type'] ?? null, ['Polygon', 'MultiPolygon'], true) && is_array($shape['coordinates'] ?? null);
        if (! $isShape || strlen((string) $json) > 200_000) {
            throw ValidationException::withMessages(['shape' => 'Cette zone ne peut pas être lue.']);
        }
        // Un contour qui se croise est réparé par PostGIS plutôt que refusé.
        $read = rescue(fn () => DB::selectOne(<<<'SQL'
            with one as (select ST_CollectionExtract(ST_MakeValid(ST_SetSRID(ST_GeomFromGeoJSON(?), 4326)), 3) as area)
            select ST_AsEWKT(area, 7) as area, ST_IsEmpty(area) as empty, ST_NPoints(area) as points, ST_Area(area::geography) / 1e6 as km2,
                ST_XMin(area) >= -180 and ST_XMax(area) <= 180 and ST_YMin(area) >= -85 and ST_YMax(area) <= 85 as on_earth
            from one
            SQL, [$json]), report: false);
        $sorry = match (true) {
            $read === null || $read->empty || ! $read->on_earth => 'Cette zone ne peut pas être lue. Redessinez-la.',
            $read->points > self::MOST_POINTS => 'Ce contour est trop détaillé.',
            $read->km2 > self::LARGEST_KM2 => 'Cette zone est trop grande.',
            $read->km2 < 0.001 => 'Cette zone est trop petite : le GPS se trompe de plusieurs mètres.',
            default => null,
        };
        if ($sorry !== null) {
            throw ValidationException::withMessages(['shape' => $sorry]);
        }

        return ['shape' => 'polygon', 'center' => null, 'radius_m' => null, 'area' => $read->area];
    }

    public function delete(string $id): void
    {
        $this->authorize(Permission::ManageZones->value);
        $zone = Zone::query()->findOrFail($id);
        $zone->delete();
        Journal::write('zone.deleted', $zone->name);
        Flux::toast('Zone supprimée. Ses alertes passées restent.');
        $this->reset();
        $this->dispatch('zones-changed', zones: ZoneShape::all());
    }

    /** @return list<array<string, mixed>>|null */
    #[Renderless]
    public function quarters(string $words, Places $places): ?array
    {
        return $this->ask(fn () => $places->quarters(mb_substr($words, 0, 80)));
    }

    /** @return array<string, mixed>|null */
    #[Renderless]
    public function quarter(string $id, string $name, Places $places): ?array
    {
        return $this->ask(fn () => $places->quarter($id, mb_substr($name, 0, 80)));
    }

    /** @return array<string, mixed>|null */
    #[Renderless]
    public function reach(float $latitude, float $longitude, int $minutes, Places $places): ?array
    {
        return $this->ask(fn () => $places->reach(new Coordinate($latitude, $longitude), max(2, min(60, $minutes))));
    }

    public function render(): View
    {
        return view('livewire.zones', [
            'zones' => Zone::query()->withCount('vehicles')->orderBy('name')->get(),
            'inside' => DB::table('zone_presences')->where('zone_presences.organization_id', Auth::user()->organization_id)->where('inside', true)
                ->join('vehicles', 'vehicles.id', '=', 'zone_presences.vehicle_id')->whereNull('vehicles.archived_at')
                ->selectRaw('zone_id, count(*) as total')->groupBy('zone_id')->pluck('total', 'zone_id'),
            'vehicles' => Vehicle::query()->active()->orderBy('name')->get(),
            'shapes' => ZoneShape::all(),
            'center' => app(Places::class)->around(),
        ]);
    }
}
