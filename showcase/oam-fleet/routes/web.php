<?php

declare(strict_types=1);

use App\Http\Controllers\AttachmentController;
use App\Http\Controllers\StatisticsExportController;
use App\Livewire;
use App\Support\Journal;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Route;

Route::middleware('guest')->group(function (): void {
    Route::livewire('connexion', Livewire\Auth\Login::class)->name('login');
    Route::livewire('inscription', Livewire\Auth\Register::class)->name('register');
    Route::livewire('mot-de-passe-oublie', Livewire\Auth\ForgotPassword::class)->name('password.request');
    Route::livewire('nouveau-mot-de-passe/{token}', Livewire\Auth\ResetPassword::class)->name('password.reset');
    Route::livewire('invitation/{token}', Livewire\Auth\AcceptInvitation::class)->name('invitation');
});

Route::middleware('auth')->group(function (): void {
    Route::post('deconnexion', function (Request $request) {
        Journal::write('session.closed');
        Auth::logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return redirect()->route('login');
    })->name('logout');

    Route::livewire('/', Livewire\Live::class)->name('live');
    Route::livewire('historique', Livewire\History::class)->name('history');
    Route::livewire('alertes', Livewire\Alerts::class)->name('alerts');
    Route::livewire('incidents', Livewire\Incidents::class)->name('incidents');
    Route::livewire('incidents/{incident}', Livewire\IncidentPage::class)->whereUuid('incident')->name('incidents.show');
    Route::livewire('vehicules', Livewire\Vehicles::class)->name('vehicles');
    Route::livewire('vehicules/{vehicle}', Livewire\VehiclePage::class)->whereUuid('vehicle')->name('vehicles.show');
    Route::livewire('chauffeurs', Livewire\Drivers::class)->name('drivers');
    Route::livewire('zones', Livewire\Zones::class)->name('zones');
    Route::livewire('echeances', Livewire\Documents::class)->name('documents');
    Route::livewire('statistiques', Livewire\Statistics::class)->name('statistics');
    Route::get('statistiques.csv', StatisticsExportController::class)->name('statistics.export');
    Route::livewire('equipe', Livewire\Team::class)->name('team');
    Route::livewire('mon-compte', Livewire\Profile::class)->name('profile');
    Route::livewire('boitiers', Livewire\Devices::class)->middleware('can:manage-fleet')->name('devices');
    Route::livewire('reglages', Livewire\OrganizationSettings::class)->middleware('can:manage-organization')->name('organization');
    Route::livewire('journal', Livewire\JournalPage::class)->middleware('can:manage-team')->name('journal');
    Route::get('fichiers/{attachment}', AttachmentController::class)->whereUuid('attachment')->name('attachment');
});
