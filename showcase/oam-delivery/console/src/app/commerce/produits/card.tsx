'use client';

import type { Product } from '@contract';
import { useOptimistic, useTransition } from 'react';
import { toast } from 'sonner';
import { MotifBasin } from '@/components/basin';
import { Switch } from '@/components/ui/switch';
import { francs, weight } from '@/lib/format';
import { cn } from '@/lib/utils';
import { setAvailable } from '@/server/actions';
import { EditProduct } from './editor';

export function ProductCard({ product, api, sections }: { product: Product; api: string; sections: string[] }) {
  const [, start] = useTransition();
  const [available, show] = useOptimistic(product.available);
  const photo = product.photo && `${api}${product.photo}`;
  return (
    <li className="bg-card flex items-center gap-4 rounded-xl p-4">
      <MotifBasin motif={product.motif} photo={photo} size={76} className={cn('transition-[filter,opacity]', !available && 'opacity-55 grayscale')} />
      <div className="min-w-0 flex-1">
        <h3 className={cn('text-[15px] leading-snug font-semibold', !available && 'text-muted-foreground line-through')}>{product.name}</h3>
        <p className="mt-0.5">
          <strong className="font-semibold">{francs(product.price)}</strong>
          <span className="text-muted-foreground">, {weight(product.weightGrams)}</span>
        </p>
        <div className="mt-2 flex items-center justify-between gap-2">
          <label className="flex cursor-pointer items-center gap-2 text-[13px] font-semibold">
            <Switch
              checked={available}
              aria-label={`${product.name} disponible`}
              onCheckedChange={(on) =>
                start(async () => {
                  show(on);
                  const outcome = await setAvailable(product.id, on);
                  if (!outcome.ok) toast.error(outcome.message);
                })
              }
            />
            {available ? 'Disponible' : 'En rupture'}
          </label>
          <EditProduct product={product} photo={photo} sections={sections} />
        </div>
      </div>
    </li>
  );
}
