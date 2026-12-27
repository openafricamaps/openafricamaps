<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Enums\Role;
use Illuminate\Foundation\Testing\RefreshDatabase;
use OpenAfricaMaps\Laravel\OamClient;
use Tests\TestCase;

final class MapAddressTest extends TestCase
{
    use RefreshDatabase;

    public function test_la_page_recoit_l_adresse_publique_et_jamais_la_cle_du_serveur(): void
    {
        config([
            'openafricamaps.url' => 'http://interne:3005/v1',
            'openafricamaps.key' => 'cle-du-serveur',
            'openafricamaps.public_key' => 'cle-publique',
            'openafricamaps.public_url' => 'https://cartes.example.org/v1',
        ]);
        $page = $this->actingAs($this->user($this->organization(), Role::Viewer))->get('/')->assertOk();

        $page->assertSee('cartes.example.org')->assertSee('cle-publique')->assertDontSee('interne:3005')->assertDontSee('cle-du-serveur');
        self::assertStringContainsString('https://cartes.example.org', (string) $page->headers->get('Content-Security-Policy'));
        self::assertStringContainsString('interne', app(OamClient::class)->baseUrl);
    }
}
