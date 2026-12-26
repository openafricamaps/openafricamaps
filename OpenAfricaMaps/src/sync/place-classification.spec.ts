import { classifyOsmElement } from './places/classify-osm-element';
import { cleanPhoneNumber } from './places/phone-number';
import { preparePlace } from './places/prepared-place';
import { toSlug } from '../common/utils/slug.util';

/** Pure functions (tags in, category out): testable without a database. */
describe('place-classification — classifyOsmElement', () => {
  it('classe par tag OSM direct', () => {
    expect(classifyOsmElement({ amenity: 'pharmacy' }, 'Azar')).toBe(
      'pharmacie',
    );
    expect(classifyOsmElement({ shop: 'supermarket' }, 'Azar')).toBe(
      'supermarche',
    );
  });

  it('priorise les lieux de culte avant tout autre tag', () => {
    expect(
      classifyOsmElement({ amenity: 'place_of_worship' }, 'Grande Mosquée'),
    ).toBe('lieu-de-culte');
  });

  it('détecte une pharmacie/école nommée d’après une mosquée avant de retomber sur lieu-de-culte', () => {
    expect(
      classifyOsmElement(
        { amenity: 'place_of_worship' },
        'Pharmacie de la Mosquée',
      ),
    ).toBe('pharmacie');
    expect(
      classifyOsmElement(
        { amenity: 'place_of_worship' },
        'École de la Mosquée',
      ),
    ).toBe('education-ecole');
  });

  it('retombe sur l’analyse sémantique du nom quand aucun tag ne correspond', () => {
    expect(classifyOsmElement({}, 'Boulangerie Al Iman')).toBe(
      'boulangerie-patisserie',
    );
    expect(classifyOsmElement({}, 'Orange Money Sotuba')).toBe(
      'banque-transfert',
    );
  });

  it('écarte les tags de bruit (bancs, poubelles…) même avec un nom', () => {
    expect(classifyOsmElement({ amenity: 'bench' }, 'Banc public')).toBeNull();
  });

  it('retombe sur shop/craft générique en dernier recours', () => {
    expect(classifyOsmElement({ shop: 'variety_store' }, 'Chez Mama')).toBe(
      'boutique-kiosque',
    );
    expect(classifyOsmElement({ craft: 'blacksmith' }, 'Chez Papa')).toBe(
      'garage-reparation',
    );
  });

  it('renvoie null sans tag ni mot-clé reconnu', () => {
    expect(classifyOsmElement({}, 'XYZ123')).toBeNull();
  });
});

/** Un arrêt porte le nom du lieu d'à côté : « Pharmacie Da » n'est pas une pharmacie. */
describe('place-classification — arrêts de transport', () => {
  const busStop = { highway: 'bus_stop', public_transport: 'platform' };
  const prepare = (tags: Record<string, string>, name: string) =>
    preparePlace({
      osmRef: 'node/1',
      tags: { ...tags, name },
      latitude: 12.6392,
      longitude: -8.0028,
      knownCategories: new Set([
        'pharmacie',
        'station-service',
        'boutique-kiosque',
        'lieu-de-culte',
        'services-administration',
      ]),
    });

  it.each([
    'Pharmacie Da',
    'Station Total',
    'Ecobank',
    'Lycée Da',
    'Mairie Da',
    'Cinema Sô Da',
    'Eglise Da',
  ])('garde « %s » comme repère, sans catégorie', (name) => {
    expect(prepare(busStop, name)).toMatchObject({
      name,
      categorySlug: null,
      osmKey: 'highway=bus_stop',
    });
  });

  it.each([
    [{ highway: 'bus_stop' }, 'highway=bus_stop'],
    [{ public_transport: 'platform' }, 'public_transport=platform'],
    [{ public_transport: 'stop_position' }, 'public_transport=stop_position'],
    [{ public_transport: 'station' }, 'public_transport=station'],
  ])('reconnaît un arrêt à ses étiquettes : %j', (tags, osmKey) => {
    expect(prepare(tags, 'Pharmacie Da')).toMatchObject({
      categorySlug: null,
      osmKey,
    });
  });

  it.each([
    [{ amenity: 'pharmacy' }, 'pharmacie', 'amenity=pharmacy'],
    [{ amenity: 'fuel' }, 'station-service', 'amenity=fuel'],
    [
      { amenity: 'bus_station' },
      'services-administration',
      'amenity=bus_station',
    ],
    [{ shop: 'variety_store' }, 'boutique-kiosque', 'shop=variety_store'],
    [
      { amenity: 'place_of_worship' },
      'lieu-de-culte',
      'amenity=place_of_worship',
    ],
  ])(
    'suit la vraie étiquette quand l’arrêt en porte une : %j',
    (tags, categorySlug, osmKey) => {
      // Le nom dit autre chose exprès : seule l'étiquette compte.
      expect(prepare({ ...busStop, ...tags }, 'Mairie Da')).toMatchObject({
        categorySlug,
        osmKey,
      });
    },
  );

  it('ignore toujours un arrêt dont le nom ne cite aucun lieu connu', () => {
    expect(prepare(busStop, 'Arrêt Sotrama')).toBeNull();
  });

  it('ignore toujours un arrêt aussi étiqueté comme abri', () => {
    expect(
      prepare({ ...busStop, amenity: 'shelter' }, 'Pharmacie Da'),
    ).toBeNull();
  });

  it('lit toujours le nom d’un lieu qui n’est pas un arrêt', () => {
    expect(prepare({ public_transport: 'no' }, 'Pharmacie Da')).toMatchObject({
      categorySlug: 'pharmacie',
      osmKey: null,
    });
  });
});

describe('place-classification — cleanPhoneNumber', () => {
  it('formate un numéro local à 8 chiffres avec l’indicatif +223', () => {
    expect(cleanPhoneNumber('76123456')).toBe('+223 76 12 34 56');
  });

  it('formate un numéro déjà international (11 chiffres, 223 en tête)', () => {
    expect(cleanPhoneNumber('22376123456')).toBe('+223 76 12 34 56');
  });

  it('laisse tel quel un numéro plus long non reconnu, plutôt que de l’inventer', () => {
    expect(cleanPhoneNumber('+33 6 12 34 56 78')).toBe('+33 6 12 34 56 78');
  });

  it('renvoie null pour une entrée vide ou trop courte', () => {
    expect(cleanPhoneNumber(undefined)).toBeNull();
    expect(cleanPhoneNumber('123')).toBeNull();
  });
});

describe('place-classification — toSlug', () => {
  it('normalise accents, espaces et casse', () => {
    expect(toSlug('Pâtisserie Général Été')).toBe('patisserie-general-ete');
  });
});
