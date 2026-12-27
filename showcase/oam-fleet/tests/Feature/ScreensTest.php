<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Enums\Role;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use OpenAfricaMaps\Laravel\Facades\Oam;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Support\Fleet;
use Tests\TestCase;

/** Chaque page, avec des données et sans, pour chaque rôle. Le chargement paresseux est interdit : un oubli casse ici. */
final class ScreensTest extends TestCase
{
    use RefreshDatabase;

    private const PAGES = ['/', '/historique', '/alertes', '/incidents', '/vehicules', '/chauffeurs', '/zones', '/echeances', '/statistiques', '/equipe', '/mon-compte'];

    private const RESERVED = ['/boitiers' => [Role::Owner, Role::Manager], '/journal' => [Role::Owner, Role::Manager], '/reglages' => [Role::Owner]];

    protected function setUp(): void
    {
        parent::setUp();
        Oam::fake();
        Storage::fake();
    }

    /** @return array<string, array{Role}> */
    public static function roles(): array
    {
        return array_combine(array_column(Role::cases(), 'value'), array_map(static fn (Role $role): array => [$role], Role::cases()));
    }

    #[DataProvider('roles')]
    public function test_les_pages_s_ouvrent_pour_chaque_role(Role $role): void
    {
        $organization = $this->organization();
        $fleet = $this->in($organization, fn () => Fleet::in($organization, 'Alpha'));
        $this->actingAs($this->user($organization, $role));
        foreach ([...self::PAGES, "/vehicules/{$fleet->vehicle->id}", "/incidents/{$fleet->incident->id}", "/fichiers/{$fleet->attachment->id}", '/statistiques.csv'] as $page) {
            $this->get($page)->assertOk();
        }
        foreach (self::RESERVED as $page => $allowed) {
            $this->get($page)->assertStatus(in_array($role, $allowed, true) ? 200 : 403);
        }
    }

    public function test_une_organisation_neuve_n_a_que_des_pages_vides_et_pas_d_erreur(): void
    {
        $this->actingAs($this->user($this->organization()));
        foreach ([...self::PAGES, ...array_keys(self::RESERVED), '/statistiques.csv'] as $page) {
            $this->get($page)->assertOk();
        }
        $this->get('/vehicules')->assertSee('Votre flotte est vide');
        $this->get('/alertes')->assertSee('Rien à traiter');
    }

    public function test_sans_compte_tout_mene_a_la_connexion(): void
    {
        foreach ([...self::PAGES, ...array_keys(self::RESERVED), '/statistiques.csv'] as $page) {
            $this->get($page)->assertRedirect('/connexion');
        }
        foreach (['/connexion', '/inscription', '/mot-de-passe-oublie'] as $page) {
            $this->get($page)->assertOk();
        }
    }

    public function test_les_en_tetes_de_securite_sont_la(): void
    {
        $answer = $this->get('/connexion')->assertHeader('X-Content-Type-Options', 'nosniff');
        $policy = (string) $answer->headers->get('Content-Security-Policy');
        self::assertStringContainsString("frame-ancestors 'none'", $policy);
        self::assertStringNotContainsString("script-src 'self' 'unsafe-inline'", $policy);
        // Chaque script de la page porte le jeton de cette réponse.
        preg_match("/'nonce-([^']+)'/", $policy, $nonce);
        preg_match_all('/<script(?![^>]*type="application\/json")[^>]*>/', (string) $answer->getContent(), $scripts);
        self::assertNotEmpty($scripts[0]);
        foreach ($scripts[0] as $script) {
            self::assertStringContainsString($nonce[1], $script);
        }
    }

    public function test_les_statistiques_et_leur_fichier_disent_la_meme_chose(): void
    {
        $organization = $this->organization();
        $this->in($organization, function () use ($organization): void {
            Fleet::in($organization, 'Alpha')->vehicle->update(['name' => '=HYPERLINK("x")']);
        });
        $this->actingAs($this->user($organization));
        $this->get('/statistiques?jours=7')->assertSee('12,3');
        $file = $this->get('/statistiques.csv?jours=7')->streamedContent();
        self::assertStringContainsString("\"'=HYPERLINK(\"\"x\"\")\";ALPHA;", $file);
        self::assertStringContainsString(';12,3;1;1;50;10;64;', $file);
    }
}
