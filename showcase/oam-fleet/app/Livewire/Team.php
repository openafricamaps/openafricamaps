<?php

declare(strict_types=1);

namespace App\Livewire;

use App\Enums\Permission;
use App\Enums\Role;
use App\Mail\InvitationMail;
use App\Models\Invitation;
use App\Models\User;
use App\Support\Journal;
use Flux\Flux;
use Illuminate\Contracts\View\View;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Livewire\Attributes\Locked;
use Livewire\Attributes\Title;
use Livewire\Component;

#[Title('Équipe')]
final class Team extends Component
{
    public string $email = '';

    public string $role = 'dispatcher';

    /** Montré après l'envoi : tout le monde ne lit pas ses e-mails, on peut l'envoyer autrement. */
    #[Locked]
    public ?string $link = null;

    public function open(): void
    {
        $this->authorize(Permission::ManageTeam->value);
        $this->reset();
        $this->resetValidation();
        $this->modal('invite')->show();
    }

    public function invite(): void
    {
        $this->authorize(Permission::ManageTeam->value);
        $this->email = Str::lower(trim($this->email));
        $input = $this->validate([
            'email' => ['required', 'email', 'max:160', Rule::unique('users', 'email')],
            'role' => ['required', Rule::enum(Role::class)],
        ], ['email.unique' => 'Cette adresse a déjà un compte.'], ['email' => 'adresse e-mail', 'role' => 'rôle']);
        $this->mayGive(Role::from($input['role']));

        $token = Str::random(48);
        Invitation::query()->updateOrCreate(['email' => $input['email']], [
            'role' => $input['role'],
            'token_hash' => hash('sha256', $token),
            'invited_by' => Auth::id(),
            'expires_at' => now()->addDays(7),
        ]);
        $this->link = route('invitation', $token);
        rescue(fn () => Mail::to($input['email'])->send(new InvitationMail(Auth::user()->name, Auth::user()->organization->name, $this->link)));
        Journal::write('invitation.sent', $input['email'], ['rôle' => Role::from($input['role'])->label()]);
    }

    public function cancel(string $id): void
    {
        $this->authorize(Permission::ManageTeam->value);
        $invitation = Invitation::query()->findOrFail($id);
        $invitation->delete();
        Journal::write('invitation.canceled', $invitation->email);
    }

    public function change(string $id, string $role): void
    {
        $user = $this->other($id);
        $role = Role::from($role);
        $this->mayGive($role);
        $user->update(['role' => $role]);
        Journal::write('user.role', $user->name, ['rôle' => $role->label()]);
        Flux::toast("{$user->name} : {$role->label()}.", variant: 'success');
    }

    public function suspend(string $id): void
    {
        $user = $this->other($id);
        $user->update(['suspended_at' => $user->suspended_at === null ? now() : null, 'remember_token' => null]);
        if ($user->suspended_at !== null) {
            DB::table('sessions')->where('user_id', $user->id)->delete();
        }
        Journal::write($user->suspended_at === null ? 'user.restored' : 'user.suspended', $user->name);
    }

    /** Une autre personne, et jamais un propriétaire pour qui ne l'est pas. Il reste donc toujours un propriétaire. */
    private function other(string $id): User
    {
        $this->authorize(Permission::ManageTeam->value);
        $user = User::query()->findOrFail($id);
        abort_if($user->id === Auth::id(), 403, 'On ne change pas son propre rôle.');
        abort_if($user->role === Role::Owner && Auth::user()->role !== Role::Owner, 403);

        return $user;
    }

    private function mayGive(Role $role): void
    {
        abort_if($role === Role::Owner && Auth::user()->role !== Role::Owner, 403);
    }

    public function render(): View
    {
        return view('livewire.team', [
            'members' => User::query()->orderByRaw('suspended_at is not null')->orderBy('name')->get(),
            'invitations' => Auth::user()->can(Permission::ManageTeam->value) ? Invitation::query()->orderBy('expires_at')->get() : collect(),
            'roles' => array_filter(Role::cases(), fn (Role $role): bool => $role !== Role::Owner || Auth::user()->role === Role::Owner),
        ]);
    }
}
