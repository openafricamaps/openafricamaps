<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Trip;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use OpenAfricaMaps\Laravel\Exceptions\OamConnectionException;
use OpenAfricaMaps\Laravel\Facades\Oam;
use Tests\Support\Fleet;
use Tests\TestCase;

/** OpenAfricaMaps ne répond pas : rien n'est perdu, rien n'est inventé. */
final class LateTripsTest extends TestCase
{
    use RefreshDatabase;

    public function test_un_trajet_sans_reponse_est_repris_pendant_deux_jours(): void
    {
        $organization = $this->organization();
        $this->actingAs($this->user($organization));
        $fleet = $this->in($organization, fn () => Fleet::in($organization, 'Alpha'));
        $recent = $fleet->trip;
        $recent->update(['matching' => 'failed', 'start_place' => null, 'end_place' => null, 'started_at' => now()->subHours(3), 'ended_at' => now()->subHours(2)]);
        foreach ([150, 140, 130] as $index => $minutes) {
            DB::table('positions')->insert(['vehicle_id' => $recent->vehicle_id, 'organization_id' => $organization->id, 'recorded_at' => now()->subMinutes($minutes), 'received_at' => now(), 'location' => DB::raw('ST_SetSRID(ST_MakePoint('.(-8 + $index / 100).', 12.64), 4326)'), 'speed_kmh' => 30]);
        }
        $old = $recent->replicate()->fill(['started_at' => now()->subDays(9), 'ended_at' => now()->subDays(9)->addHour()]);
        $old->save();
        self::assertStringContainsString('n’a pas répondu', (string) $recent->doubt());

        $down = new OamConnectionException('Panne simulée');
        Oam::fake(['reverse' => $down, 'mapMatching' => $down]);
        $this->artisan('fleet:finish-trips', ['--retry' => true])->expectsOutput('1 trajets en file.')->assertSuccessful();

        self::assertSame('failed', $recent->fresh()?->matching);
        self::assertSame('lieu sans nom', Trip::query()->findOrFail($recent->id)->place('start'));
        self::assertSame('failed', $old->fresh()?->matching);
    }
}
