<?php

declare(strict_types=1);

namespace App\Livewire;

use App\Support\Journal;
use Flux\Flux;
use Illuminate\Contracts\View\View;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password;
use Livewire\Attributes\Title;
use Livewire\Component;

#[Title('Mon compte')]
final class Profile extends Component
{
    public string $name = '';

    public string $current = '';

    public string $password = '';

    public function mount(): void
    {
        $this->name = Auth::user()->name;
    }

    public function rename(): void
    {
        $this->validate(['name' => ['required', 'string', 'min:2', 'max:80']], attributes: ['name' => 'nom']);
        Auth::user()->update(['name' => $this->name]);
        Flux::toast('Nom enregistré.', variant: 'success');
    }

    public function changePassword(): void
    {
        $this->validate(['current' => ['required', 'current_password'], 'password' => ['required', Password::defaults()]], ['current.current_password' => 'Ce n’est pas votre mot de passe actuel.'], ['current' => 'mot de passe actuel', 'password' => 'nouveau mot de passe']);
        Auth::user()->forceFill(['password' => $this->password, 'remember_token' => Str::random(60)])->save();
        DB::table('sessions')->where('user_id', Auth::id())->where('id', '!=', session()->getId())->delete();
        Journal::write('user.password');
        $this->reset('current', 'password');
        Flux::toast('Mot de passe changé. Les autres appareils sont déconnectés.', variant: 'success');
    }

    public function render(): View
    {
        return view('livewire.profile');
    }
}
