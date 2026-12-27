<?php

declare(strict_types=1);

namespace App\Enums;

/** Le rôle d'une personne dans son organisation. */
enum Role: string
{
    case Owner = 'owner';
    case Manager = 'manager';
    case Dispatcher = 'dispatcher';
    case Viewer = 'viewer';

    public function label(): string
    {
        return match ($this) {
            self::Owner => 'Propriétaire',
            self::Manager => 'Gestionnaire',
            self::Dispatcher => 'Répartiteur',
            self::Viewer => 'Lecture seule',
        };
    }

    public function describe(): string
    {
        return match ($this) {
            self::Owner => 'Tout, avec l’organisation et les rôles',
            self::Manager => 'Véhicules, chauffeurs, boîtiers, documents, zones et équipe',
            self::Dispatcher => 'Suivi, zones, alertes, affectations et incidents',
            self::Viewer => 'Consulte sans rien changer',
        };
    }

    public function allows(Permission $permission): bool
    {
        return match ($this) {
            self::Owner => true,
            self::Manager => $permission !== Permission::ManageOrganization,
            self::Dispatcher => in_array($permission, [
                Permission::ManageZones,
                Permission::HandleAlerts,
                Permission::AssignDrivers,
                Permission::ManageIncidents,
            ], true),
            self::Viewer => false,
        };
    }
}
