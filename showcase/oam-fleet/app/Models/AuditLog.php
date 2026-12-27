<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Model;

/**
 * @property int $id
 * @property string $organization_id
 * @property string|null $user_id
 * @property string $user_name
 * @property string $action
 * @property string|null $subject
 * @property array<array-key, mixed>|null $details
 * @property string|null $ip
 * @property CarbonImmutable $created_at
 */
class AuditLog extends Model
{
    use BelongsToOrganization;

    public const UPDATED_AT = null;

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'details' => 'array',
            'created_at' => 'immutable_datetime',
        ];
    }

    /** L'action, en français. */
    public function says(): string
    {
        return match ($this->action) {
            'session.opened' => 'A ouvert une session',
            'session.closed' => 'A fermé sa session',
            'organization.created' => 'A créé l’organisation',
            'organization.updated' => 'A changé les réglages',
            'vehicle.created' => 'A ajouté un véhicule',
            'vehicle.updated' => 'A modifié un véhicule',
            'vehicle.archived' => 'A archivé un véhicule',
            'vehicle.restored' => 'A remis un véhicule en service',
            'driver.created' => 'A ajouté un chauffeur',
            'driver.updated' => 'A modifié un chauffeur',
            'driver.archived' => 'A archivé un chauffeur',
            'driver.restored' => 'A remis un chauffeur dans la liste',
            'driver.assigned' => 'A changé le chauffeur d’un véhicule',
            'zone.created' => 'A dessiné une zone',
            'zone.updated' => 'A modifié une zone',
            'zone.deleted' => 'A supprimé une zone',
            'alerts.acknowledged' => 'A traité des alertes',
            'incident.created' => 'A déclaré un incident',
            'incident.moved' => 'A fait avancer un incident',
            'document.created' => 'A ajouté un document',
            'document.updated' => 'A modifié un document',
            'document.deleted' => 'A supprimé un document',
            'device.created' => 'A installé un boîtier',
            'device.renewed' => 'A changé le jeton d’un boîtier',
            'device.revoked' => 'A coupé un boîtier',
            'invitation.sent' => 'A invité une personne',
            'invitation.canceled' => 'A annulé une invitation',
            'invitation.accepted' => 'A rejoint l’organisation',
            'user.role' => 'A changé un rôle',
            'user.suspended' => 'A suspendu un compte',
            'user.restored' => 'A rétabli un compte',
            'user.password' => 'A changé son mot de passe',
            default => $this->action,
        };
    }
}
