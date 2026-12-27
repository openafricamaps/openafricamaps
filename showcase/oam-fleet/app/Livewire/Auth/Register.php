<?php

declare(strict_types=1);

namespace App\Livewire\Auth;

use App\Enums\Role;
use App\Models\Organization;
use App\Models\User;
use App\Support\Journal;
use App\Support\TimeZones;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;
use Livewire\Attributes\Layout;
use Livewire\Attributes\Title;
use Livewire\Component;

#[Layout('layouts::guest')]
#[Title('Créer une organisation')]
final class Register extends Component
{
    public string $organization = '';

    public string $timezone = 'Africa/Bamako';

    public string $name = '';

    public string $email = '';

    public string $password = '';

    public function register(): mixed
    {
        $this->email = Str::lower(trim($this->email));
        $input = $this->validate([
            'organization' => ['required', 'string', 'min:2', 'max:80'],
            'timezone' => ['required', Rule::in(array_keys(TimeZones::all()))],
            'name' => ['required', 'string', 'min:2', 'max:80'],
            'email' => ['required', 'email', 'max:160', 'unique:users,email'],
            'password' => ['required', Password::defaults()],
        ], attributes: ['organization' => 'nom de l’organisation', 'timezone' => 'fuseau horaire', 'name' => 'nom', 'email' => 'adresse e-mail', 'password' => 'mot de passe']);

        $user = DB::transaction(fn (): User => User::query()->create([
            'organization_id' => Organization::query()->create(['name' => $input['organization'], 'timezone' => $input['timezone']])->id,
            'name' => $input['name'],
            'email' => $input['email'],
            'password' => $input['password'],
            'role' => Role::Owner,
        ]));
        Auth::login($user);
        session()->regenerate();
        Journal::write('organization.created', $input['organization']);

        return $this->redirectRoute('vehicles');
    }
}
