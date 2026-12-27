'use client';

import type { Order } from '@contract';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog';
import { refuseOrder } from '@/server/actions';

const REASONS = ['Un produit est épuisé.', 'Trop de commandes en ce moment.', 'Nous fermons.', 'Nous n’avons plus de gaz ou de courant.'];

/** Un refus s'explique toujours : le client lit la phrase choisie. */
export function RefuseDialog({ order, onChange }: { order: Order; onChange: (order: Order) => void }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost">Refuser</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="sign text-xl">Refuser {order.code}</DialogTitle>
          <DialogDescription>{order.client.name} lira la raison choisie. Rien ne lui est facturé.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-2">
          {REASONS.map((reason) => (
            <Button
              key={reason}
              variant="outline"
              size="lg"
              className="justify-start"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const outcome = await refuseOrder(order.id, reason);
                  if (!outcome.ok) return void toast.error(outcome.message);
                  onChange(outcome.value);
                  setOpen(false);
                })
              }
            >
              {reason}
            </Button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
