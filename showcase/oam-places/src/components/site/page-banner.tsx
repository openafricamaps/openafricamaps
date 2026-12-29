import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Weave } from './weave';

/** Le haut d'une page simple : un titre, une phrase, sur un bandeau de tissu. */
export function PageBanner({
  title,
  above,
  aside,
  width = 'max-w-3xl',
  children,
}: {
  title: string;
  above?: ReactNode;
  aside?: ReactNode;
  /** La largeur du contenu de la page, pour que les bords s'alignent. */
  width?: string;
  children?: ReactNode;
}) {
  return (
    <div className="relative overflow-hidden border-b bg-wash">
      <Weave className="text-primary opacity-12 [mask-image:linear-gradient(to_left,black,transparent_70%)]" />
      <div className={cn('relative mx-auto flex flex-wrap items-end justify-between gap-x-8 gap-y-4 px-4 py-9 sm:px-6 sm:py-12', width)}>
        <div className="min-w-0">
          {above}
          <h1 className="title text-2xl sm:text-3xl">{title}</h1>
          {children && <div className="mt-2.5 max-w-[60ch] text-muted-foreground">{children}</div>}
        </div>
        {aside}
      </div>
    </div>
  );
}
