<?php

declare(strict_types=1);

namespace App\Livewire\Auth;

use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
use Livewire\Attributes\Layout;
use Livewire\Attributes\Title;
use Livewire\Attributes\Validate;
use Livewire\Component;

#[Layout('layouts::guest')]
#[Title('Mot de passe oublié')]
final class ForgotPassword extends Component
{
    #[Validate('required|email', as: 'adresse e-mail')]
    public string $email = '';

    public bool $sent = false;

    public function send(): void
    {
        $this->validate();
        Password::sendResetLink(['email' => Str::lower(trim($this->email))]);
        // La même réponse dans tous les cas : on ne dit pas qui a un compte.
        $this->sent = true;
    }
}
