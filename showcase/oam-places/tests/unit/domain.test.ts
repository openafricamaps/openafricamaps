import { describe, expect, it } from 'vitest';
import { boundsOf } from '@/components/map/viewport';
import { ALL_SECTIONS, CATEGORY_SLUGS, TRANSIT_STOP, categoryName, sectionOf } from '@/domain/categories';
import { changedFields, editSchema, newPlaceSchema, reportSchema, type PlaceFields } from '@/domain/contribution';
import { describeContribution } from '@/domain/contribution-text';
import { centerOf, distanceBetween, placePath, slugify } from '@/domain/place';
import { can } from '@/domain/roles';
import { fromLandmark } from '@/domain/spoken-address';
import { formatDistance, formatDuration, plural } from '@/lib/format';
import { safeReturn } from '@/lib/return-to';

const fields: PlaceFields = {
  name: 'Pharmacie du Fleuve',
  category: 'pharmacie',
  latitude: 12.63,
  longitude: -8,
  landmark: null,
  phone: null,
  website: null,
  openingHours: null,
};

describe('lieux', () => {
  it('fait une adresse lisible et sûre', () => {
    expect(slugify('Hôpital Gabriel Touré (CHU)')).toBe('hopital-gabriel-toure-chu');
    expect(placePath({ id: 'custom:a/b', name: 'Été' })).toBe('/lieu/custom%3Aa%2Fb/ete');
    expect(placePath({ id: 'n1', name: 'ߒߞߏ' })).toBe('/lieu/n1');
  });

  it('mesure les distances', () => {
    const meters = distanceBetween({ latitude: 12.6392, longitude: -8.0028 }, { latitude: 12.6492, longitude: -8.0028 });
    expect(meters).toBeCloseTo(1112, 0);
  });

  it('calcule la zone visible sans attendre la carte', () => {
    const center = { latitude: 12.6392, longitude: -8.0028 };
    const bounds = boundsOf(center, 14, 800, 600);
    const middle = centerOf(bounds);
    expect(middle.latitude).toBeCloseTo(center.latitude, 4);
    expect(middle.longitude).toBeCloseTo(center.longitude, 6);
    // Zoom 14 avec des tuiles de 512 px : 800 px font environ 0,034 degré.
    expect(bounds[2] - bounds[0]).toBeCloseTo((800 / (512 * 2 ** 14)) * 360, 8);
  });

  it('dit l’adresse comme on la dit à Bamako', () => {
    const landmark = { name: 'École de la République', position: { latitude: 12.63, longitude: -8 } };
    expect(fromLandmark(landmark, { latitude: 12.6304, longitude: -8 })).toBe('À 45 m au nord d’École de la République');
    expect(fromLandmark({ ...landmark, name: 'Mairie' }, { latitude: 12.63, longitude: -7.998 })).toBe('À 220 m à l’est de Mairie');
    expect(fromLandmark(landmark, landmark.position)).toBe('Juste à côté d’École de la République');
  });
});

describe('catégories', () => {
  it('range chaque catégorie dans une seule rubrique', () => {
    for (const slug of CATEGORY_SLUGS) {
      expect(ALL_SECTIONS.filter((s) => (s.categories as readonly string[]).includes(slug))).toHaveLength(1);
      expect(sectionOf(slug)).toBeDefined();
    }
  });

  it('nomme même ce qu’il ne connaît pas', () => {
    expect(categoryName(TRANSIT_STOP)).toBe('Arrêt de transport');
    expect(categoryName('nouvelle-categorie')).toBe('Lieu');
    expect(categoryName(null)).toBe('Lieu');
  });
});

describe('contributions', () => {
  it('nettoie ce que la personne écrit', () => {
    const { fields: clean } = newPlaceSchema.parse({
      fields: { ...fields, name: '  Chez   Awa ', phone: ' ', website: 'exemple.ml', openingHours: 'Mo-Sa 08:00-18:00' },
    });
    expect(clean).toMatchObject({ phone: null, website: 'https://exemple.ml', openingHours: 'Mo-Sa 08:00-18:00' });
  });

  it('refuse ce qui ne va pas, champ par champ', () => {
    const bad = newPlaceSchema.safeParse({
      fields: { ...fields, name: 'A', category: 'inconnue', phone: 'appelez-moi', website: 'javascript:alert(1)', openingHours: 'le matin' },
    });
    const paths = bad.error!.issues.map((issue) => issue.path.at(-1));
    expect(new Set(paths)).toEqual(new Set(['name', 'category', 'phone', 'website', 'openingHours']));
  });

  it('n’invente pas les champs absents d’une correction', () => {
    const { fields: sent } = editSchema.parse({ placeId: 'n1', fields: { phone: '+223 20 22 98 12' } });
    expect(sent).toEqual({ phone: '+223 20 22 98 12' });
  });

  it('demande une explication quand le motif est « autre chose »', () => {
    expect(reportSchema.safeParse({ placeId: 'n1', reason: 'other' }).success).toBe(false);
    expect(reportSchema.safeParse({ placeId: 'n1', reason: 'closed' }).success).toBe(true);
  });

  it('compte la position pour un seul champ, et ignore un déplacement invisible', () => {
    expect(changedFields(fields, { ...fields, latitude: 12.6301, phone: '+223 1' })).toEqual(['phone', 'latitude']);
    expect(changedFields(fields, { ...fields, latitude: 12.630001 })).toEqual([]);
    const row = { kind: 'edit', before: fields, after: { ...fields, phone: '1', latitude: 12.64 }, reason: null } as const;
    expect(describeContribution(row)).toBe('Change : téléphone, position');
  });
});

describe('droits et adresses de retour', () => {
  it('donne à chaque rôle ce qu’il lui faut', () => {
    expect(can('member', 'moderate')).toBe(false);
    expect(can('moderator', 'moderate')).toBe(true);
    expect(can('moderator', 'manageUsers')).toBe(false);
    expect(can('admin', 'readAuditLog')).toBe(true);
  });

  it('ne renvoie jamais vers un autre site', () => {
    expect(safeReturn('/lieu/n1/ecole?x=1#itineraire')).toBe('/lieu/n1/ecole?x=1#itineraire');
    for (const bad of ['https://ailleurs.example', '//ailleurs.example', '/\\ailleurs.example', 'javascript:alert(1)', undefined, ['/a']]) {
      expect(safeReturn(bad)).toBe('/');
    }
  });
});

describe('écriture des nombres', () => {
  it('suit l’usage français', () => {
    expect(formatDistance(84.4)).toBe('84 m');
    expect(formatDistance(1240)).toBe('1,2 km');
    expect(formatDuration(329)).toBe('5 min');
    expect(formatDuration(4200)).toBe('1 h 10');
    expect(plural(1, 'lieu', 'lieux')).toBe('1 lieu');
    expect(plural(0, 'envoi')).toBe('0 envoi');
  });
});
