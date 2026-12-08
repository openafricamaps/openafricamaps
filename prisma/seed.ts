import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

import {
  createPgPoolConfig,
  LOCAL_DATABASE_URL,
} from '../src/prisma/pg-pool.factory';

/**
 * Reference data the API needs before any import: the place categories.
 *
 * The slugs are stable identifiers: the OSM classifier
 * (`src/sync/places/`) maps tags to them. Every write is an upsert, so the
 * seed is safe to run on every deployment.
 *
 *     pnpm seed
 */
export const CATEGORIES = [
  {
    slug: 'restaurant-alimentation',
    name: 'Food & Drink',
    icon: 'utensils:#ea580c',
    description: 'Restaurants, fast food, cafés, bars and ice-cream shops',
  },
  {
    slug: 'boulangerie-patisserie',
    name: 'Bakery & Pastry',
    icon: 'cake:#d97706',
    description: 'Bakeries, pastry shops and bread depots',
  },
  {
    slug: 'pharmacie',
    name: 'Pharmacy',
    icon: 'pill:#059669',
    description: 'Pharmacies and medicine depots',
  },
  {
    slug: 'sante-clinique',
    name: 'Health',
    icon: 'heart-pulse:#dc2626',
    description: 'Hospitals, clinics, health centres, doctors and maternities',
  },
  {
    slug: 'lieu-de-culte',
    name: 'Place of Worship',
    icon: 'landmark:#0284c7',
    description: 'Mosques, churches, chapels, temples and cathedrals',
  },
  {
    slug: 'supermarche',
    name: 'Supermarket',
    icon: 'shopping-cart:#059669',
    description: 'Supermarkets, hypermarkets and convenience self-service',
  },
  {
    slug: 'boutique-kiosque',
    name: 'Shop & Grocery',
    icon: 'shopping-bag:#d97706',
    description: 'Neighbourhood groceries, small shops and kiosks',
  },
  {
    slug: 'marche-commerce',
    name: 'Market',
    icon: 'store:#ca8a04',
    description: 'Markets, butchers, fishmongers and market halls',
  },
  {
    slug: 'banque-transfert',
    name: 'Bank & Money Transfer',
    icon: 'banknote:#2563eb',
    description: 'Banks, ATMs, mobile money agents and currency exchange',
  },
  {
    slug: 'station-service',
    name: 'Fuel Station',
    icon: 'fuel:#e11d48',
    description: 'Fuel stations and gas cylinder sellers',
  },
  {
    slug: 'hotel-hebergement',
    name: 'Accommodation',
    icon: 'hotel:#7c3aed',
    description: 'Hotels, guest houses, hostels and serviced apartments',
  },
  {
    slug: 'coiffure-beaute',
    name: 'Hair & Beauty',
    icon: 'scissors:#ec4899',
    description: 'Hairdressers, barbers, beauty salons and cosmetics',
  },
  {
    slug: 'mode-habillement',
    name: 'Clothing & Tailoring',
    icon: 'shirt:#8b5cf6',
    description: 'Tailors, clothes, fabrics and shoes',
  },
  {
    slug: 'garage-reparation',
    name: 'Vehicle Repair',
    icon: 'wrench:#475569',
    description: 'Car and motorbike garages, tyre repair and car wash',
  },
  {
    slug: 'education-ecole',
    name: 'Education',
    icon: 'graduation-cap:#0284c7',
    description: 'Schools, colleges, universities, institutes and libraries',
  },
  {
    slug: 'telephonie-electronique',
    name: 'Phones & Electronics',
    icon: 'store:#0d9488',
    description: 'Phones, accessories, computers, electronics and hardware',
  },
  {
    slug: 'services-administration',
    name: 'Public Services',
    icon: 'building-2:#0891b2',
    description:
      'Town halls, police, post offices, internet cafés and public services',
  },
  {
    slug: 'sport-loisirs',
    name: 'Sport, Leisure & Culture',
    icon: 'trophy:#16a34a',
    description: 'Stadiums, sports grounds, gyms, cultural centres and parks',
  },
] as const;

export async function seed(prisma: PrismaClient): Promise<void> {
  for (const [index, category] of CATEGORIES.entries()) {
    const data = {
      name: category.name,
      icon: category.icon,
      description: category.description,
      sortOrder: index + 1,
      isActive: true,
    };
    await prisma.category.upsert({
      where: { slug: category.slug },
      update: data,
      create: { slug: category.slug, ...data },
    });
  }
  console.log(`Seeded ${CATEGORIES.length} place categories.`);
}

if (require.main === module) {
  const config = createPgPoolConfig(
    process.env.DATABASE_URL ?? LOCAL_DATABASE_URL,
  );
  const prisma = new PrismaClient({ adapter: new PrismaPg(config) });

  seed(prisma)
    .catch((error) => {
      console.error('Seed failed:', error);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
