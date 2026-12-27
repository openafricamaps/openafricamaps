'use client';

import { LocateFixed } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { toast } from '@/components/keyframery/toast';
import { Button } from '@/components/ui/button';
import { LOCATE_TEXT, LocateFailure, locate } from '@/lib/locate';

/** Demande la position au navigateur, puis ouvre la carte autour. */
export function NearMeButton({ className }: { className?: string }) {
  const router = useRouter();
  return (
    <Button
      look="quiet"
      className={`px-3.5 ${className ?? ''}`}
      // Le bouton montre l'attente tant que la promesse n'a pas répondu.
      onClick={async () => {
        try {
          const here = await locate();
          // À une dizaine de mètres près : cette adresse peut être partagée.
          const spot = `${here.latitude.toFixed(4)},${here.longitude.toFixed(4)}`;
          router.push(`/carte?moi=${spot}&centre=${spot}&zoom=15.5`);
        } catch (error) {
          const kind = error instanceof LocateFailure ? error.kind : 'unavailable';
          toast(LOCATE_TEXT[kind].title, { description: LOCATE_TEXT[kind].help, type: 'warning' });
        }
      }}
    >
      <LocateFixed aria-hidden />
      Autour de moi
    </Button>
  );
}
