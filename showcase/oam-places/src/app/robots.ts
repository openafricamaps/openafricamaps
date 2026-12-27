import type { MetadataRoute } from 'next';
import { env } from '@/lib/env';

export const dynamic = 'force-dynamic';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/admin', '/api/', '/ajouter', '/corriger/', '/connexion', '/inscription', '/mes-contributions'],
    },
    sitemap: `${env().APP_URL}/sitemap.xml`,
  };
}
