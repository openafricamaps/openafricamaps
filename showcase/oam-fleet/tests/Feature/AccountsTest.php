<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Enums\Role;
use App\Livewire;
use App\Livewire\Auth\AcceptInvitation;
use App\Livewire\Auth\ForgotPassword;
use App\Livewire\Auth\Login;
use App\Livewire\Auth\Register;
use App\Livewire\Auth\ResetPassword;
use App\Mail\InvitationMail;
use App\Models\AuditLog;
use App\Models\Invitation;
use App\Models\User;
use Illuminate\Auth\Notifications\ResetPassword as ResetMail;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Notification;
use Livewire\Livewire as Screens;
use OpenAfricaMaps\Laravel\Facades\Oam;
use Tests\TestCase;

final class AccountsTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Oam::fake();
    }

    private function signIn(string $email, string $password = self::PASSWORD): mixed
    {
        return Screens::test(Login::class)->set('email', $email)->set('password', $password)->call('login');
    }

    public function test_creer_une_organisation_puis_se_reconnecter(): void
    {
        Screens::test(Register::class)->set('organization', 'Sahel Fret')->set('timezone', 'Africa/Niamey')->set('name', 'Issa Garba')
            ->set('email', ' ISSA@example.org ')->set('password', self::PASSWORD)->call('register')->assertRedirect('/vehicules');
        $user = auth()->user();
        self::assertSame(['issa@example.org', Role::Owner, 'Africa/Niamey', false], [$user->email, $user->role, $user->organization->timezone, $user->organization->is_demo]);
        $this->post('/deconnexion')->assertRedirect('/connexion');
        $this->assertGuest();
        $this->signIn('Issa@Example.org')->assertRedirect('/');
        self::assertSame(['organization.created', 'session.closed', 'session.opened'], AuditLog::query()->orderBy('id')->pluck('action')->all());
    }

    public function test_un_mot_de_passe_faible_ou_une_adresse_prise_sont_refuses(): void
    {
        $this->user($this->organization(), email: 'prise@example.org');
        Screens::test(Register::class)->set('organization', 'X Fret')->set('name', 'Issa')->set('email', 'PRISE@example.org')->set('password', 'court')
            ->call('register')->assertHasErrors(['email', 'password'])->assertSee('Il faut au moins 10 caractères.');
        $this->assertGuest();
    }

    public function test_cinq_essais_puis_une_minute(): void
    {
        $user = $this->user($this->organization());
        foreach (range(1, 5) as $try) {
            $this->signIn($user->email, 'mauvais')->assertHasErrors('email')->assertSet('password', '');
        }
        $this->signIn($user->email)->assertHasErrors('email')->assertSee('Trop d’essais');
        $this->travel(61)->seconds();
        $this->signIn($user->email)->assertRedirect('/');
    }

    public function test_une_personne_suspendue_ne_rentre_plus_et_perd_sa_session(): void
    {
        $organization = $this->organization();
        [$owner, $viewer] = [$this->user($organization), $this->user($organization, Role::Viewer)];
        $this->actingAs($viewer)->get('/vehicules')->assertOk();
        $this->actingAs($owner);
        Screens::test(Livewire\Team::class)->call('suspend', $viewer->id);
        $this->actingAs($viewer->refresh())->get('/vehicules')->assertRedirect('/connexion');
        $this->assertGuest();
        $this->signIn($viewer->email)->assertHasErrors('email');
    }

    public function test_une_invitation_sert_une_fois_et_expire(): void
    {
        Mail::fake();
        $organization = $this->organization('Sahel Fret');
        $this->actingAs($this->user($organization, Role::Manager));
        $link = Screens::test(Livewire\Team::class)->set('email', 'Ami@example.org')->set('role', 'dispatcher')->call('invite')->assertHasNoErrors()->get('link');
        Mail::assertSent(InvitationMail::class, fn (InvitationMail $mail): bool => $mail->hasTo('ami@example.org') && str_contains($mail->render(), $link));
        $token = basename($link);
        self::assertStringNotContainsString($token, Invitation::query()->firstOrFail()->toJson());
        auth()->logout();

        $this->get($link)->assertOk()->assertSee('Sahel Fret');
        $this->get('/invitation/autre-chose')->assertOk()->assertDontSee('Sahel Fret');
        $this->travel(8)->days();
        Screens::test(AcceptInvitation::class, ['token' => $token])->set('name', 'Ami')->set('password', self::PASSWORD)->call('accept');
        $this->assertGuest();
        $this->travelBack();
        Screens::test(AcceptInvitation::class, ['token' => $token])->set('name', 'Ami')->set('password', self::PASSWORD)->call('accept')->assertRedirect('/');
        self::assertSame([$organization->id, Role::Dispatcher], [auth()->user()->organization_id, auth()->user()->role]);
        auth()->logout();
        Screens::test(AcceptInvitation::class, ['token' => $token])->set('name', 'Autre')->set('password', self::PASSWORD)->call('accept');
        $this->assertGuest();
    }

    public function test_changer_un_mot_de_passe_oublie(): void
    {
        Notification::fake();
        $user = $this->user($this->organization());
        Screens::test(ForgotPassword::class)->set('email', 'inconnu@example.org')->call('send')->assertHasNoErrors();
        Notification::assertNothingSent();
        Screens::test(ForgotPassword::class)->set('email', $user->email)->call('send')->assertHasNoErrors();
        $token = '';
        Notification::assertSentTo($user, ResetMail::class, function (ResetMail $mail) use ($user, &$token): bool {
            $token = $mail->token;

            return $mail->toMail($user)->subject === 'Choisir un nouveau mot de passe';
        });
        $reset = fn (string $token) => Screens::test(ResetPassword::class, ['token' => $token])->set('email', $user->email)->set('password', 'nouveaumot2026')->call('save');
        $reset('faux')->assertHasErrors('email');
        $reset($token)->assertHasNoErrors();
        auth()->logout();
        $this->signIn($user->email)->assertHasErrors('email');
        $this->signIn($user->email, 'nouveaumot2026')->assertRedirect('/');
    }

    public function test_changer_son_mot_de_passe_demande_l_ancien(): void
    {
        $user = $this->user($this->organization());
        $this->actingAs($user);
        $names = fn () => User::query()->findOrFail($user->id)->password;
        $before = $names();
        $form = Screens::test(Livewire\Profile::class);
        $form->set('current', 'faux')->set('password', 'nouveaumot2026')->call('changePassword')->assertHasErrors('current');
        self::assertSame($before, $names());
        $form->set('current', self::PASSWORD)->set('password', 'nouveaumot2026')->call('changePassword')->assertHasNoErrors();
        self::assertNotSame($before, $names());
    }
}
