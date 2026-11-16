import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec';

import { MapsService } from './maps.service';
import { MAP_STYLES, type MapStyleId } from './styles/map-style-catalog';
import { isMapStyleId } from './map-styles';
import type { PublicGeoService } from '../public-geo.service';

/**
 * Un style qui compile n'est pas un style qui s'affiche.
 *
 * D'où le validateur OFFICIEL de MapLibre, utilisé ici comme test : c'est
 * exactement le code qui refusera le style dans le navigateur de vos
 * utilisateurs. Une couche pointant vers une source absente, une expression mal
 * formée, une propriété de peinture inventée — rien de tout cela ne se voit à
 * la compilation, et tout se voit ici.
 *
 * OpenAfricaMaps LOCAL MAP PIPELINE : la source vectorielle est désormais TOUJOURS
 * Martin (voir `MapsService`) — plus de fournisseur à choisir, plus de repli.
 * `serviceWith(env)` fait varier `MARTIN_URL`/`MAPS_GLYPHS_URL`/
 * `MAPS_SPRITE_URL`, lues à la construction comme dans l'application.
 */

// `metadata()` (testé dans son propre bloc plus bas) est le seul point
// d'entrée qui consulte `PublicGeoService` : aucun test de style n'en a
// besoin, d'où ce faux minimal plutôt qu'un vrai service branché sur Prisma.
const fakeGeo = {
  listCountries: () => Promise.resolve([]),
} as unknown as PublicGeoService;

/** Variables lues par `MapsService` à la construction — voir `serviceWith`. */
const MAP_ENV_KEYS = [
  'MARTIN_URL',
  'MAPS_GLYPHS_URL',
  'MAPS_SPRITE_URL',
  'MAPS_SATELLITE_TILES_URL',
] as const;

function serviceWith(env: Record<string, string | undefined>): MapsService {
  const saved = { ...process.env };
  // Hermétique à `.env` : sans ce nettoyage, une valeur laissée par un
  // développement local (ex. d'anciens MAPS_GLYPHS_URL pointant OpenFreeMap)
  // fausserait silencieusement « aucune configuration » d'un test à l'autre.
  for (const key of MAP_ENV_KEYS) delete process.env[key];
  Object.assign(process.env, env);
  try {
    // Les URL sont lues à la construction : le service doit donc naître APRÈS
    // la configuration, comme dans l'application.
    return new MapsService(fakeGeo);
  } finally {
    process.env = saved;
  }
}

describe('styles servis', () => {
  const service = serviceWith({});

  it.each(MAP_STYLES.map((s) => s.id))(
    'le style « %s » est valide au sens de la spécification MapLibre',
    async (id) => {
      const errors = validateStyleMin((await service.style(id)) as never);
      expect(errors).toEqual([]);
    },
  );

  it.each(MAP_STYLES.map((s) => s.id))(
    'chaque couche de « %s » désigne une source déclarée',
    async (id) => {
      const style = (await service.style(id)) as unknown as {
        sources: Record<string, unknown>;
        layers: Array<{ id: string; source?: string }>;
      };

      // Une couche orpheline ne provoque pas d'erreur bruyante : elle
      // disparaît, et la carte a simplement l'air incomplète.
      for (const layer of style.layers) {
        if (!layer.source) continue;
        expect(Object.keys(style.sources)).toContain(layer.source);
      }
    },
  );

  it('ouvre la carte sur Bamako', async () => {
    const style = (await service.style('standard')) as unknown as {
      center: [number, number];
    };
    // Un style qui s'ouvre au large du golfe de Guinée passe pour cassé.
    expect(style.center[0]).toBeCloseTo(-8.0, 1);
    expect(style.center[1]).toBeCloseTo(12.6, 1);
  });

  it('porte l’attribution OpenStreetMap sur les tuiles', async () => {
    const style = (await service.style('standard')) as unknown as {
      sources: Record<string, { attribution?: string }>;
    };
    // L'ODbL impose l'attribution : la retirer du style serait une infraction,
    // et MapLibre l'affiche automatiquement quand elle est là.
    expect(style.sources.openmaptiles.attribution).toContain('OpenStreetMap');
  });
});

describe('source vectorielle — Martin (local)', () => {
  it('pointe la source composite Martin par défaut (MARTIN_URL non renseignée)', async () => {
    const style = (await serviceWith({}).style('standard')) as unknown as {
      sources: Record<string, { tiles?: string[] }>;
    };
    expect(style.sources.openmaptiles.tiles?.[0]).toBe(
      'http://localhost:3300/segments,waterways,water_bodies,green_areas,admin_area/{z}/{x}/{y}',
    );
  });

  it('suit MARTIN_URL quand elle est renseignée', async () => {
    const style = (await serviceWith({
      MARTIN_URL: 'http://martin:3000',
    }).style('standard')) as unknown as {
      sources: Record<string, { tiles?: string[] }>;
    };
    expect(style.sources.openmaptiles.tiles?.[0]).toBe(
      'http://martin:3000/segments,waterways,water_bodies,green_areas,admin_area/{z}/{x}/{y}',
    );
  });

  it('remplace localhost par l’hôte joint par le client (téléphone sur le Wi-Fi)', async () => {
    const style = (await serviceWith({}).style(
      'standard',
      '192.168.1.2:3000',
    )) as unknown as { sources: Record<string, { tiles?: string[] }> };
    expect(style.sources.openmaptiles.tiles?.[0]).toBe(
      'http://192.168.1.2:3300/segments,waterways,water_bodies,green_areas,admin_area/{z}/{x}/{y}',
    );
  });

  it('ne touche pas un MARTIN_URL explicite même si l’hôte du client diffère', async () => {
    const style = (await serviceWith({
      MARTIN_URL: 'http://martin:3000',
    }).style('standard', '192.168.1.2:3000')) as unknown as {
      sources: Record<string, { tiles?: string[] }>;
    };
    expect(style.sources.openmaptiles.tiles?.[0]).toBe(
      'http://martin:3000/segments,waterways,water_bodies,green_areas,admin_area/{z}/{x}/{y}',
    );
  });

  it('sert les polices et le sprite lui-même, à l’hôte du client', async () => {
    const style = (await serviceWith({}).style(
      'standard',
      '192.168.1.2:3000',
    )) as unknown as { glyphs?: string; sprite?: string };
    expect(style.glyphs).toBe(
      'http://192.168.1.2:3000/static/maps/fonts/{fontstack}/{range}.pbf',
    );
    expect(style.sprite).toBe(
      'http://192.168.1.2:3000/static/maps/sprites/oam/sprite',
    );
  });

  it('suit le protocole d’un proxy (x-forwarded-proto)', async () => {
    const style = (await serviceWith({}).style(
      'standard',
      'maps.example.org',
      'https,http',
    )) as unknown as { glyphs?: string };
    expect(style.glyphs).toBe(
      'https://maps.example.org/static/maps/fonts/{fontstack}/{range}.pbf',
    );
  });

  it('laisse MAPS_GLYPHS_URL remplacer les polices hébergées', async () => {
    const style = (await serviceWith({
      MAPS_GLYPHS_URL: 'https://maps.example.org/fonts/{fontstack}/{range}.pbf',
    }).style('standard', '192.168.1.2:3000')) as unknown as {
      glyphs?: string;
      sprite?: string;
    };
    expect(style.glyphs).toBe(
      'https://maps.example.org/fonts/{fontstack}/{range}.pbf',
    );
    expect(style.sprite).toContain('/static/maps/sprites/oam/sprite');
  });

  it('omet glyphs/sprite quand aucun serveur n’est configuré — Martin n’en sert pas', async () => {
    const style = (await serviceWith({}).style('standard')) as unknown as {
      glyphs?: string;
      sprite?: string;
    };
    expect(style.glyphs).toBeUndefined();
    expect(style.sprite).toBeUndefined();
  });

  it('suit les polices et les icônes quand elles sont configurées', async () => {
    const service = serviceWith({
      MAPS_GLYPHS_URL: 'https://maps.example.org/fonts/{fontstack}/{range}.pbf',
      MAPS_SPRITE_URL: 'https://maps.example.org/sprites/oam',
    });

    const style = (await service.style('standard')) as unknown as {
      glyphs: string;
      sprite: string;
    };

    expect(style.glyphs).toContain('maps.example.org');
    expect(style.sprite).toContain('maps.example.org');
  });

  it('est toujours auto-hébergé — Martin est le seul fournisseur', () => {
    expect(serviceWith({}).selfHosted()).toBe(true);
  });
});

describe('catalogue', () => {
  it('donne des URL absolues, prêtes à passer à MapLibre', () => {
    const styles = serviceWith({}).catalogue('https://maps.example.org/v1');

    expect(styles).toHaveLength(MAP_STYLES.length);
    expect(styles[0].url).toBe(
      'https://maps.example.org/v1/maps/styles/standard',
    );
  });

  it('ne reconnaît que les styles publiés', () => {
    expect(isMapStyleId('standard')).toBe(true);
    expect(isMapStyleId('../../etc/passwd')).toBe(false);
    expect(isMapStyleId('liberty')).toBe(false);
  });
});

describe('cohérence des palettes', () => {
  it.each<[MapStyleId, MapStyleId]>([['standard', 'dark']])(
    '« %s » et « %s » exposent exactement les mêmes couches',
    async (light, dark) => {
      const service = serviceWith({});
      const ids = async (id: MapStyleId) =>
        (
          (await service.style(id)) as unknown as {
            layers: Array<{ id: string }>;
          }
        ).layers.map((l) => l.id);

      // Basculer de jour à nuit doit changer les couleurs, jamais le contenu :
      // une rue visible le jour et absente la nuit serait un piège.
      expect(await ids(light)).toEqual(await ids(dark));
    },
  );
});

/**
 * Le fond de conduite.
 *
 * Sa palette n'est pas décorative : chaque écart de luminosité y porte une
 * information qu'un conducteur lit sans y penser. Une retouche « pour faire
 * joli » qui aplatit la hiérarchie ne se verrait qu'au volant, de nuit.
 */
describe('style navigation', () => {
  const service = serviceWith({});

  /** Luminance relative WCAG, pour comparer deux teintes objectivement. */
  const luminance = (hex: string): number => {
    const n = parseInt(hex.slice(1), 16);
    const channels = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
      const c = v / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  };

  const colorOf = async (
    layerId: string,
    property: string,
  ): Promise<string> => {
    const style = (await service.style('navigation')) as unknown as {
      layers: Array<{ id: string; paint?: Record<string, unknown> }>;
    };
    const layer = style.layers.find((l) => l.id === layerId);
    // Jest n'accepte pas de message en second argument d'`expect` — c'est une
    // signature Vitest. On leve donc nous-memes, avec le nom de la couche.
    if (!layer?.paint)
      throw new Error(`couche « ${layerId} » absente du style`);
    return layer.paint[property] as string;
  };

  it('est publié au catalogue', () => {
    expect(isMapStyleId('navigation')).toBe(true);
    expect(MAP_STYLES.map((s) => s.id)).toContain('navigation');
  });

  it('classe les routes par luminosité, de la rue à l’autoroute', async () => {
    // Au volant on suit une intensité, pas un nom de couleur : si les trois
    // niveaux se valent, la hiérarchie du réseau disparaît.
    const minor = luminance(await colorOf('road-minor', 'line-color'));
    const major = luminance(await colorOf('road-major', 'line-color'));
    const motorway = luminance(await colorOf('road-motorway', 'line-color'));
    expect(minor).toBeLessThan(major);
    expect(major).toBeLessThan(motorway);
  });

  it('garde le liseré plus sombre que la chaussée qu’il borde', async () => {
    // C'est lui qui sépare deux rues qui se touchent à un carrefour.
    expect(luminance(await colorOf('road-casing', 'line-color'))).toBeLessThan(
      luminance(await colorOf('road-minor', 'line-color')),
    );
  });

  it('efface le décor derrière les chaussées', async () => {
    const minor = luminance(await colorOf('road-minor', 'line-color'));
    expect(
      luminance(await colorOf('background', 'background-color')),
    ).toBeLessThan(minor);
    expect(luminance(await colorOf('building', 'fill-color'))).toBeLessThan(
      minor,
    );
  });

  it('sépare l’eau du goudron par la teinte, pas par la clarté', async () => {
    // Deux bleus voisins et un fleuve devient une avenue. L'eau tire donc vers
    // le vert : c'est cet écart-là qui la distingue.
    const water = await colorOf('water', 'fill-color');
    const road = await colorOf('road-minor', 'line-color');
    const greenMinusBlue = (hex: string) =>
      parseInt(hex.slice(3, 5), 16) - parseInt(hex.slice(5, 7), 16);
    expect(greenMinusBlue(water)).toBeGreaterThan(greenMinusBlue(road));
  });
});

describe('metadata', () => {
  function serviceWithGeo(
    env: Record<string, string | undefined>,
    codes: string[],
  ): MapsService {
    const saved = { ...process.env };
    for (const key of MAP_ENV_KEYS) delete process.env[key];
    Object.assign(process.env, env);
    try {
      const geo = {
        listCountries: () => Promise.resolve(codes.map((code) => ({ code }))),
      } as unknown as PublicGeoService;
      return new MapsService(geo);
    } finally {
      process.env = saved;
    }
  }

  it('ne recopie pas le catalogue de /maps/styles', async () => {
    const service = serviceWithGeo({}, []);
    const data = await service.metadata('https://maps.example.org/v1');
    const serialized = JSON.stringify(data);

    // Ni la liste des styles, ni leurs couches — seulement une référence.
    expect(data).not.toHaveProperty('styles');
    expect(serialized).not.toContain('"layers"');
    expect(data.stylesUrl).toBe('https://maps.example.org/v1/maps/styles');
  });

  it('pointe le style principal sur la même base que les autres URL', async () => {
    const service = serviceWithGeo({}, []);
    const data = await service.metadata('https://maps.example.org/v1');
    expect(data.primaryStyleUrl).toBe(
      'https://maps.example.org/v1/maps/styles/standard',
    );
  });

  it('décrit la source XYZ de Martin', async () => {
    const service = serviceWithGeo({ MARTIN_URL: 'http://martin:3000' }, []);
    const data = await service.metadata('https://maps.example.org/v1');
    expect(data.vectorSource).toEqual({
      type: 'xyz',
      url: 'http://martin:3000/segments,waterways,water_bodies,green_areas,admin_area/{z}/{x}/{y}',
      format: 'pbf',
    });
  });

  it('signale toujours un fournisseur auto-hébergé — Martin est local', async () => {
    const service = serviceWithGeo({}, []);
    const data = await service.metadata('https://maps.example.org/v1');
    expect(data.selfHosted).toBe(true);
  });

  it("rapporte la couverture géographique de l'API, pas celle des tuiles", async () => {
    const service = serviceWithGeo({}, ['ml', 'sn']);
    const data = await service.metadata('https://maps.example.org/v1');
    expect(data.coverage).toEqual({ countries: ['ml', 'sn'] });
  });

  it("ne porte pas son propre champ d'attribution — l'enveloppe s'en charge", async () => {
    const service = serviceWithGeo({}, []);
    const data = await service.metadata('https://maps.example.org/v1');
    expect(data).not.toHaveProperty('attribution');
  });
});
