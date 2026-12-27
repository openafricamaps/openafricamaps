<?php

declare(strict_types=1);

namespace App\Enums;

/** Ce qu'un rôle peut changer. Lire est ouvert à toute l'organisation. */
enum Permission: string
{
    case ManageOrganization = 'manage-organization';
    case ManageTeam = 'manage-team';
    case ManageFleet = 'manage-fleet';
    case ManageDocuments = 'manage-documents';
    case ManageZones = 'manage-zones';
    case AssignDrivers = 'assign-drivers';
    case HandleAlerts = 'handle-alerts';
    case ManageIncidents = 'manage-incidents';

    public function label(): string
    {
        return match ($this) {
            self::ManageOrganization => 'Régler l’organisation',
            self::ManageTeam => 'Gérer l’équipe',
            self::ManageFleet => 'Gérer véhicules, chauffeurs et boîtiers',
            self::ManageDocuments => 'Gérer les documents',
            self::ManageZones => 'Dessiner les zones',
            self::AssignDrivers => 'Affecter les chauffeurs',
            self::HandleAlerts => 'Traiter les alertes',
            self::ManageIncidents => 'Suivre les incidents',
        };
    }
}
