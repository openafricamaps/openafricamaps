'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { toast } from 'sonner';
import { Button, field } from '@/components/controls';
import { NoteDialog } from '@/components/note-dialog';
import { ROLE } from '@/lib/format';
import type { Member, Role } from '@/lib/types';
import { cn } from '@/lib/utils';
import { setRole, suspendMember } from '@/server/actions';

export function MemberActions({ member, self, admin }: { member: Member; self: boolean; admin: boolean }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const done = (said: string) => {
    toast.success(said);
    router.refresh();
  };
  if (self) return <p className="text-soft w-72 text-right max-lg:w-auto">C’est vous</p>;
  // Une relectrice ne touche pas à l'équipe : le serveur refuserait.
  const allowed = admin || member.role === 'member';
  return (
    <div className="flex w-72 justify-end gap-2 max-lg:w-auto">
      {admin && !member.suspended && (
        <select
          aria-label={`Rôle de ${member.name}`}
          value={member.role}
          disabled={busy}
          className={cn(field, 'h-11 w-auto')}
          onChange={(event) => {
            const role = event.target.value as Role;
            start(async () => {
              const outcome = await setRole(member.id, role);
              if (outcome.ok) done(`${member.name} : ${ROLE[role].toLowerCase()}`);
              else toast.error(outcome.message);
            });
          }}
        >
          {Object.entries(ROLE).map(([role, text]) => (
            <option key={role} value={role}>
              {text}
            </option>
          ))}
        </select>
      )}
      {allowed && !member.suspended && (
        <NoteDialog
          trigger="Suspendre…"
          title={`Suspendre ${member.name}`}
          label="La raison, pour le journal"
          phrases={['Fausses annonces répétées.', 'Demande d’argent avant la visite.']}
          confirm="Suspendre le compte"
          least={5}
          disabled={busy}
          onConfirm={(note) => suspendMember(member.id, true, note)}
          onDone={() => done(`Le compte de ${member.name} est suspendu`)}
        >
          Ses sessions se ferment et ses annonces quittent la recherche. Rétablir le compte ne remet pas les annonces en ligne.
        </NoteDialog>
      )}
      {allowed && member.suspended && (
        <Button
          disabled={busy}
          onClick={() =>
            start(async () => {
              const outcome = await suspendMember(member.id, false, '');
              if (outcome.ok) done(`Le compte de ${member.name} est rétabli`);
              else toast.error(outcome.message);
            })
          }
        >
          Rétablir
        </Button>
      )}
    </div>
  );
}
