<?php

declare(strict_types=1);

namespace App\Livewire\Auth;

use App\Models\User;
use Illuminate\Auth\Events\PasswordReset;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules;
use Livewire\Attributes\Layout;
use Livewire\Attributes\Locked;
use Livewire\Attributes\Title;
use Livewire\Component;

#[Layout('layouts::guest')]
#[Title('Nouveau mot de passe')]
final class ResetPassword extends Component
{
    #[Locked]
    public string $token = '';

    public string $email = '';

    public string $password = '';

    public function mount(string $token): void
    {
        $this->token = $token;
        $this->email = (string) request()->query('email', '');
    }

    public function save(): mixed
    {
        $this->validate(['email' => 'required|email', 'password' => ['required', Rules\Password::defaults()]], attributes: ['email' => 'adresse e-mail', 'password' => 'mot de passe']);
        $status = Password::reset(
            ['email' => $this->email, 'password' => $this->password, 'token' => $this->token],
            function (User $user, string $password): void {
                $user->forceFill(['password' => $password, 'remember_token' => Str::random(60)])->save();
                // Les autres appareils doivent se reconnecter.
                DB::table('sessions')->where('user_id', $user->id)->delete();
                event(new PasswordReset($user));
            },
        );
        if ($status !== Password::PASSWORD_RESET) {
            $this->addError('email', 'Ce lien n’est plus valable. Demandez-en un nouveau.');

            return null;
        }
        session()->flash('status', 'Mot de passe changé. Connectez-vous.');

        return $this->redirectRoute('login');
    }
}
