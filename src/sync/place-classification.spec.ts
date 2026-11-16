import { classifyOsmElement } from './places/classify-osm-element';
import { cleanPhoneNumber } from './places/phone-number';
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
