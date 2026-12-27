import type { Metadata } from 'next';
import { z } from 'zod';
import { Explorer } from '@/components/explore/explorer';
import type { Filters } from '@/components/explore/filters';
import { Header } from '@/components/site/header';
import { findSection } from '@/domain/categories';
import { city } from '@/lib/env';
import { position } from '@/server/api';
import { findLocality } from '@/server/guide-index';
import { mapsConfig } from '@/server/maps';

type Search = Record<string, string | string[] | undefined>;

// Une valeur mal écrite dans l'adresse est ignorée, pas refusée.
const params = z.object({
  rubrique: z.string().optional().catch(undefined),
  q: z.string().trim().max(80).optional().catch(undefined),
  quartier: z.string().max(60).optional().catch(undefined),
  adresse: z.string().trim().max(120).optional().catch(undefined),
  ouvert: z.literal('1').optional().catch(undefined),
  centre: position.optional().catch(undefined),
  zoom: z.coerce.number().min(3).max(20).optional().catch(undefined),
  moi: position.optional().catch(undefined),
});

export async function generateMetadata({ searchParams }: { searchParams: Promise<Search> }): Promise<Metadata> {
  const { rubrique, quartier } = params.parse(await searchParams);
  const section = findSection(rubrique);
  const locality = quartier ? await findLocality(quartier) : null;
  const where = locality ? `${locality.name}, ${city().name}` : city().name;
  const canonical = new URLSearchParams();
  if (section) canonical.set('rubrique', section.slug);
  if (locality) canonical.set('quartier', locality.id);
  return {
    title: `${section?.name ?? 'Carte des lieux'} à ${where}`,
    alternates: { canonical: canonical.size > 0 ? `/carte?${canonical}` : '/carte' },
  };
}

export default async function ExplorePage({ searchParams }: { searchParams: Promise<Search> }) {
  const query = params.parse(await searchParams);
  const { name, center, radiusMeters, timeZone } = city();
  const locality = query.quartier ? await findLocality(query.quartier) : null;
  const filters: Filters = {
    section: findSection(query.rubrique)?.slug,
    text: query.q || undefined,
    locality: locality ? { id: locality.id, name: locality.name } : undefined,
    open: query.ouvert === '1' || undefined,
  };
  const start = query.centre ?? locality?.center;
  return (
    <div className="flex h-dvh flex-col">
      <Header query={query.q} />
      <Explorer
        // Une autre recherche depuis l'en-tête repart de zéro.
        key={JSON.stringify([query.rubrique, query.q, query.quartier, query.adresse, query.moi])}
        maps={mapsConfig()}
        city={{ name, center, radiusMeters, timeZone }}
        initialFilters={filters}
        initialView={start ? { center: start, zoom: query.zoom ?? (locality ? 14.5 : 15) } : null}
        initialMe={query.moi ?? null}
        landmark={query.adresse && query.centre ? { name: query.adresse, position: query.centre } : null}
      />
    </div>
  );
}
