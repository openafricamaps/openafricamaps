import { Logger } from '@nestjs/common';
import {
  COD_AB_ATTRIBUTION,
  GEOBOUNDARIES_ATTRIBUTION,
} from '../../public-api/interceptors/envelope.interceptor';
import { CountryBoundariesService } from '../country-boundaries.service';
import * as codAbImport from './cod-ab.import';
import * as countryIso3 from './country-iso3';
import * as countryRows from './country-rows';
import * as geoBoundariesImport from './geoboundaries.import';

describe('Pan-African boundaries cascade and attribution', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('parses geoBoundaries features into AreaRow entries', () => {
    const rows = geoBoundariesImport.parseGeoBoundariesRows(
      {
        type: 'FeatureCollection',
        features: [
          {
            properties: {
              shapeID: 'KEN-ADM1-001',
              shapeName: 'Nairobi',
            },
            geometry: {
              type: 'Polygon',
              coordinates: [
                [
                  [36.7, -1.3],
                  [36.9, -1.3],
                  [36.9, -1.2],
                  [36.7, -1.2],
                  [36.7, -1.3],
                ],
              ],
            },
          },
          {
            properties: { shapeID: 'BAD', shapeName: '' },
            geometry: null,
          },
        ],
      },
      1,
    );

    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      level: 1,
      pcode: 'KEN-ADM1-001',
      name: 'Nairobi',
      parentPcode: null,
    });
    const parsed = JSON.parse(rows[0].geojson) as { type: string };
    expect(parsed.type).toBe('MultiPolygon');
  });

  it('falls back from COD-AB to geoBoundaries, then defers to OSM staging', async () => {
    const service = new CountryBoundariesService();
    const fakeClient = { release: jest.fn() };
    jest.spyOn(service as any, 'getPool').mockReturnValue({
      connect: jest.fn().mockResolvedValue(fakeClient),
      end: jest.fn(),
    });
    jest.spyOn(countryRows, 'loadCountry').mockResolvedValue({
      id: 'c1',
      code: 'KE',
      iso3: 'KEN',
      name: 'Kenya',
      has_bbox: false,
      has_boundary: false,
    });
    jest.spyOn(countryIso3, 'ensureIso3').mockResolvedValue('KEN');

    // Case 1: COD-AB returns null -> geoBoundaries succeeds
    jest.spyOn(codAbImport, 'importCodAb').mockResolvedValueOnce(null);
    jest
      .spyOn(geoBoundariesImport, 'importGeoBoundaries')
      .mockResolvedValueOnce(47);

    const gbResult = await service.importBoundariesForCountry('c1');
    expect(gbResult).toMatchObject({
      success: true,
      source: 'geoBoundaries',
      adminAreasCount: 47,
    });
    expect(fakeClient.release).toHaveBeenCalledTimes(1);

    // Case 2: Both COD-AB and geoBoundaries return null -> deferredToOsm: true
    jest.spyOn(codAbImport, 'importCodAb').mockResolvedValueOnce(null);
    jest
      .spyOn(geoBoundariesImport, 'importGeoBoundaries')
      .mockResolvedValueOnce(null);

    const deferredResult = await service.importBoundariesForCountry('c1');
    expect(deferredResult).toMatchObject({
      success: false,
      deferredToOsm: true,
      source: null,
      adminAreasCount: 0,
    });
    expect(fakeClient.release).toHaveBeenCalledTimes(2);
    void Logger;
  });

  it('uses pan-African COD-AB attribution URL rather than a Mali-specific link', () => {
    expect(COD_AB_ATTRIBUTION.url).not.toContain('cod-ab-mli');
    expect(COD_AB_ATTRIBUTION.url).toBe(
      'https://data.humdata.org/dashboards/cod',
    );
    expect(GEOBOUNDARIES_ATTRIBUTION.license).toBe('CC-BY-4.0');
  });
});
