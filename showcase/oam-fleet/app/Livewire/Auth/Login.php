<?php

declare(strict_types=1);

namespace App\Livewire\Auth;

use App\Support\Journal;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Livewire\Attributes\Layout;
use Livewire\Attributes\Title;
use Livewire\Attributes\Validate;
use Livewire\Component;

#[Layout('layouts::guest')]
#[Title('Connexion')]
final class Login extends Component
{
    private const TRIES = 5;

    #[Validate('required|email', as: 'adresse e-mail')]
    public string $email = '';

    #[Validate('required', as: 'mot de passe')]
    public string $password = '';

    public bool $remember = false;

    public function login(): mixed
    {
        $this->validate();
        $email = Str::lower(trim($this->email));
        $key = 'login:'.sha1($email.'|'.request()->ip());
        if (RateLimiter::tooManyAttempts($key, self::TRIES)) {
            throw ValidationException::withMessages(['email' => 'Trop d’essais. Attendez '.RateLimiter::availableIn($key).' secondes.']);
        }
        if (! Auth::attempt(['email' => $email, 'password' => $this->password, 'suspended_at' => null], $this->remember)) {
            RateLimiter::hit($key, 60);
            $this->reset('password');
            throw ValidationException::withMessages(['email' => 'Adresse ou mot de passe incorrect, ou compte suspendu.']);
        }
        RateLimiter::clear($key);
        session()->regenerate();
        Auth::user()->forceFill(['last_login_at' => now()])->save();
        Journal::write('session.opened');

        return $this->redirectIntended(route('live'));
    }
}
