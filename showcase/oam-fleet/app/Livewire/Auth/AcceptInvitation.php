<?php

declare(strict_types=1);

namespace App\Livewire\Auth;

use App\Models\Invitation;
use App\Models\User;
use App\Support\Journal;
use App\Tenancy\Tenancy;
use Illuminate\Contracts\View\View;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rules\Password;
use Livewire\Attributes\Layout;
use Livewire\Attributes\Locked;
use Livewire\Attributes\Title;
use Livewire\Component;

#[Layout('layouts::guest')]
#[Title('Invitation')]
final class AcceptInvitation extends Component
{
    #[Locked]
    public string $token = '';

    public string $name = '';

    public string $password = '';

    public function accept(): mixed
    {
        $input = $this->validate([
            'name' => ['required', 'string', 'min:2', 'max:80'],
            'password' => ['required', Password::defaults()],
        ], attributes: ['name' => 'nom', 'password' => 'mot de passe']);
        $invitation = $this->invitation();
        if ($invitation === null) {
            return null;
        }
        if (User::query()->withoutGlobalScope('organization')->where('email', $invitation->email)->exists()) {
            $this->addError('name', 'Cette adresse a déjà un compte. Demandez une invitation sur une autre adresse.');

            return null;
        }
        $user = DB::transaction(function () use ($invitation, $input): User {
            $invitation->delete();

            return User::query()->create([
                'organization_id' => $invitation->organization_id,
                'email' => $invitation->email,
                'role' => $invitation->role,
                ...$input,
            ]);
        });
        Auth::login($user);
        session()->regenerate();
        Journal::write('invitation.accepted', $user->email);

        return $this->redirectRoute('live');
    }

    /** Le jeton suffit à trouver l'invitation : personne n'est encore connecté. */
    private function invitation(): ?Invitation
    {
        return app(Tenancy::class)->everywhere(fn () => Invitation::query()->with('organization')
            ->where('token_hash', hash('sha256', $this->token))
            ->where('expires_at', '>', now())
            ->first());
    }

    public function render(): View
    {
        return view('livewire.auth.accept-invitation', ['invitation' => $this->invitation()]);
    }
}
