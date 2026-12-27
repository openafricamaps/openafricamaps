'use client';

import { useState } from 'react';
import { changeUserRole, changeUserSuspension } from '@/app/actions/admin';
import { Select } from '@/components/forms/field';
import { toast } from '@/components/keyframery/toast';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { ROLE_NAMES, type Role } from '@/domain/roles';

/** Le rôle et la suspension d'un compte. Rien ne change sans confirmation. */
export function PersonActions({ id, name, role, suspended }: { id: string; name: string; role: Role; suspended: boolean }) {
  const [nextRole, setNextRole] = useState<Role | null>(null);
  const [asking, setAsking] = useState(false);
  const run = async (send: () => ReturnType<typeof changeUserRole>, done: string) => {
    const result = await send();
    setNextRole(null);
    setAsking(false);
    toast(result.ok ? done : result.message, { type: result.ok ? 'success' : 'warning' });
  };
  return (
    <div className="flex items-center justify-end gap-2">
      <Select
        aria-label={`Rôle de ${name}`}
        value={role}
        onChange={(event) => setNextRole(event.target.value as Role)}
        className="h-9 w-40 text-sm"
      >
        {Object.entries(ROLE_NAMES).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </Select>
      <Button
        look={suspended ? 'outline' : 'quiet'}
        size="sm"
        aria-label={`${suspended ? 'Rétablir' : 'Suspendre'} ${name}`}
        className="w-24"
        onClick={() =>
          suspended
            ? run(() => changeUserSuspension({ id, suspended: false }), 'Compte rétabli')
            : setAsking(true)
        }
      >
        {suspended ? 'Rétablir' : 'Suspendre'}
      </Button>
      <ConfirmDialog
        open={nextRole !== null}
        onOpenChange={(open) => !open && setNextRole(null)}
        title="Changer ce rôle ?"
        description={
          nextRole ? `${name} passe de « ${ROLE_NAMES[role]} » à « ${ROLE_NAMES[nextRole]} », tout de suite.` : ''
        }
        action="Changer le rôle"
        onConfirm={() => run(() => changeUserRole({ id, role: nextRole }), 'Rôle changé')}
      />
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title="Suspendre ce compte ?"
        description={`${name} : le compte est déconnecté partout et ne peut plus se connecter. Ses contributions restent.`}
        action="Suspendre le compte"
        look="danger"
        onConfirm={() => run(() => changeUserSuspension({ id, suspended: true }), 'Compte suspendu')}
      />
    </div>
  );
}
