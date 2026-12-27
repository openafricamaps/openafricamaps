<?php

declare(strict_types=1);

namespace App\Providers;

use App\Enums\Permission;
use App\Models\User;
use App\Tenancy\Tenancy;
use Carbon\CarbonImmutable;
use Illuminate\Auth\EloquentUserProvider;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Date;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Illuminate\Validation\Rules\Password;

final class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        // `scoped` : une tâche de la file ne garde pas l'organisation de la précédente.
        $this->app->scoped(Tenancy::class);
    }

    public function boot(): void
    {
        Date::use(CarbonImmutable::class);
        // Une relation oubliée ou un champ inconnu casse un test, pas une page en production.
        Model::shouldBeStrict(! $this->app->isProduction());
        // On cherche une personne avant de connaître son organisation : ici seulement, sans ce filtre.
        Auth::provider('people', fn ($app, array $config) => (new EloquentUserProvider($app['hash'], $config['model']))
            ->withQuery(fn ($query) => $query->withoutGlobalScope('organization')));
        ResetPassword::toMailUsing(fn (User $user, string $token): MailMessage => (new MailMessage)
            ->subject('Choisir un nouveau mot de passe')
            ->text('mail.password', ['name' => $user->name, 'link' => route('password.reset', ['token' => $token, 'email' => $user->email])]));
        Password::defaults(fn () => Password::min(10)->letters()->numbers());

        foreach (Permission::cases() as $permission) {
            Gate::define($permission->value, fn (User $user): bool => $user->may($permission));
        }

        RateLimiter::for('devices', fn (Request $request) => [
            Limit::perMinute(120)->by('device:'.hash('sha256', (string) $request->bearerToken())),
            Limit::perMinute(1200)->by('ip:'.$request->ip()),
        ]);
    }
}
