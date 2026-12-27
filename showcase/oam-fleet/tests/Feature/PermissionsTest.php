<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Enums\Role;
use App\Livewire;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Livewire\Livewire as Screens;
use OpenAfricaMaps\Laravel\Facades\Oam;
use Tests\Support\Fleet;
use Tests\TestCase;

/** Un bouton caché ne protège rien : chaque action est appelée directement, par chaque rôle. */
final class PermissionsTest extends TestCase
{
    use RefreshDatabase;

    public function test_chaque_action_suit_le_role(): void
    {
        Oam::fake();
        Storage::fake();
        Mail::fake();
        $organization = $this->organization();
        $fleet = $this->in($organization, fn () => Fleet::in($organization, 'Alpha'));
        $colleague = $this->user($organization, Role::Viewer);
        $all = [Role::Owner, Role::Manager, Role::Dispatcher];
        $managers = [Role::Owner, Role::Manager];
        $actions = [
            'traiter une alerte' => [$all, fn () => Screens::test(Livewire\Alerts::class)->call('acknowledge', $fleet->alert->id)],
            'traiter en direct' => [$all, fn () => Screens::test(Livewire\Live::class)->call('acknowledge', $fleet->alert->id)],
            'tout traiter' => [$all, fn () => Screens::test(Livewire\Alerts::class)->call('acknowledgeAll')],
            'modifier un véhicule' => [$managers, fn () => Screens::test(Livewire\Vehicles::class)->call('edit', $fleet->vehicle->id)],
            'enregistrer un véhicule' => [$managers, fn () => Screens::test(Livewire\Vehicles::class)->call('save')],
            'affecter un chauffeur' => [$all, fn () => Screens::test(Livewire\VehiclePage::class, ['vehicle' => $fleet->vehicle])->call('assign')],
            'archiver un véhicule' => [$managers, fn () => Screens::test(Livewire\VehiclePage::class, ['vehicle' => $fleet->vehicle])->call('archive')],
            'enregistrer un chauffeur' => [$managers, fn () => Screens::test(Livewire\Drivers::class)->call('save')],
            'archiver un chauffeur' => [$managers, fn () => Screens::test(Livewire\Drivers::class)->call('archive', $fleet->driver->id)],
            'dessiner une zone' => [$all, fn () => Screens::test(Livewire\Zones::class)->call('save', 'circle', null, null)],
            'effacer une zone' => [$all, fn () => Screens::test(Livewire\Zones::class)->call('edit', $fleet->zone->id)],
            'déclarer un incident' => [$all, fn () => Screens::test(Livewire\Incidents::class)->call('save')],
            'écrire une note' => [$all, fn () => Screens::test(Livewire\IncidentPage::class, ['incident' => $fleet->incident])->set('body', 'Vu.')->call('note')],
            'changer un état' => [$all, fn () => Screens::test(Livewire\IncidentPage::class, ['incident' => $fleet->incident])->call('move', 'working')],
            'enregistrer un document' => [$managers, fn () => Screens::test(Livewire\Documents::class)->call('save')],
            'voir les boîtiers' => [$managers, fn () => Screens::test(Livewire\Devices::class)],
            'inviter' => [$managers, fn () => Screens::test(Livewire\Team::class)->call('invite')],
            'changer un rôle' => [$managers, fn () => Screens::test(Livewire\Team::class)->call('change', $colleague->id, 'viewer')],
            'régler l’organisation' => [[Role::Owner], fn () => Screens::test(Livewire\OrganizationSettings::class)->call('save')],
        ];
        foreach (Role::cases() as $role) {
            $this->actingAs($this->user($organization, $role));
            foreach ($actions as $name => [$allowed, $action]) {
                $fleet->vehicle->update(['archived_at' => null]);
                $fleet->driver->refresh()->update(['archived_at' => null]);
                $this->assertAnswers(in_array($role, $allowed, true) ? 200 : 403, $action, "{$role->label()} : {$name}");
            }
        }
    }

    public function test_un_gestionnaire_ne_fait_pas_de_proprietaire(): void
    {
        $organization = $this->organization();
        [$owner, $manager, $viewer] = [$this->user($organization), $this->user($organization, Role::Manager), $this->user($organization, Role::Viewer)];
        $this->actingAs($manager);
        $team = fn () => Screens::test(Livewire\Team::class);
        $team()->call('change', $viewer->id, 'owner')->assertForbidden();
        $team()->call('change', $owner->id, 'viewer')->assertForbidden();
        $team()->call('suspend', $owner->id)->assertForbidden();
        $team()->set('email', 'ami@example.org')->set('role', 'owner')->call('invite')->assertForbidden();
        $this->actingAs($owner);
        $team()->call('change', $owner->id, 'viewer')->assertForbidden();
        self::assertSame([Role::Owner, Role::Manager, Role::Viewer], array_map(static fn (User $user): Role => $user->refresh()->role, [$owner, $manager, $viewer]));
    }
}
