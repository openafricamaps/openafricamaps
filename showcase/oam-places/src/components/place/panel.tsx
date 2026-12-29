import type { ReactNode } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { IconTile } from '@/components/ui/icon-tile';
import type { Tone } from '@/domain/tones';

/** Un bloc de la page : une icône, un titre, un contenu. */
export function Panel({
  id,
  title,
  icon,
  tone,
  className,
  children,
}: {
  id: string;
  title: string;
  icon: ReactNode;
  tone?: Tone;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`titre-${id}`} className={className}>
      <Card className="h-full gap-3 py-5">
        <CardHeader className="px-5">
          <CardTitle>
            <h2 id={`titre-${id}`} className="title flex items-center gap-3 text-lg">
              <IconTile tone={tone}>{icon}</IconTile>
              {title}
            </h2>
          </CardTitle>
        </CardHeader>
        <CardContent className="px-5">{children}</CardContent>
      </Card>
    </section>
  );
}
