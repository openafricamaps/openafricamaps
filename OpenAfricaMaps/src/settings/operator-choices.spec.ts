import { validateSync } from 'class-validator';
import { MaxItems } from '../common/validators/max-items.validator';
import { parseWaypoints } from '../public-api/routing/directions-request';
import { parseContours } from '../public-api/routing/isochrone-request';
import { congestionMultiplier } from '../public-api/routing/traffic-profile';
import { legalPage } from '../public-api/legal/legal-page';
import { placeListCacheKey } from '../public-api/places/place-list-cache-key';
import { checkSetting, EDITABLE_SETTINGS } from './editable-settings';
import { defaultLanguage } from './languages';
import { NUMBER_SETTINGS, numberSetting } from './number-settings';
import { applyChosen } from './runtime-settings';

const choose = (values: Record<string, string>) =>
  applyChosen(new Map(Object.entries(values)));

describe('choices of the operator', () => {
  const env = { ...process.env };
  beforeEach(() => {
    for (const name of Object.keys(EDITABLE_SETTINGS)) delete process.env[name];
  });
  afterEach(() => {
    process.env = { ...env };
    applyChosen(new Map());
  });

  it('accepts every default value', () => {
    for (const [name, { fallback }] of Object.entries(EDITABLE_SETTINGS)) {
      if (fallback === '') continue;
      expect(() =>
        checkSetting(name as keyof typeof EDITABLE_SETTINGS, fallback),
      ).not.toThrow();
    }
  });

  it.each(['', '  ', '-1', '1e3', '0x10', '12.5', '501', 'many'])(
    'ignores "%s" in .env as a number of items',
    (raw) => {
      process.env.OAM_MAX_BATCH_ITEMS = raw;
      expect(numberSetting('OAM_MAX_BATCH_ITEMS')).toBe(100);
    },
  );

  it('refuses in the administration a number out of bounds', () => {
    const { max } = NUMBER_SETTINGS.OAM_MAX_TOUR_STOPS;
    expect(() => checkSetting('OAM_MAX_TOUR_STOPS', String(max))).not.toThrow();
    expect(() => checkSetting('OAM_MAX_TOUR_STOPS', String(max + 1))).toThrow(
      'use a whole number from 2 to 100',
    );
    expect(() => checkSetting('OAM_RUSH_FACTOR', '1.5')).not.toThrow();
  });

  it('applies a new limit to the next request', () => {
    const point = { latitude: 12.6, longitude: -8 };
    const three = [point, point, point];
    expect(parseWaypoints(three)).toHaveLength(3);
    choose({ OAM_MAX_WAYPOINTS: '2', OAM_MAX_ISOCHRONE_MINUTES: '90' });
    expect(() => parseWaypoints(three)).toThrow('limited to 2 points');
    expect(parseContours('75')).toEqual([75]);
  });

  it('applies a new limit to the lists of a body', () => {
    class Body {
      @MaxItems('OAM_MAX_FLEET_STOPS')
      stops = [1, 2, 3];
    }
    expect(validateSync(new Body())).toEqual([]);
    choose({ OAM_MAX_FLEET_STOPS: '2' });
    expect(validateSync(new Body())[0].constraints).toEqual({
      maxItems: 'stops must contain no more than 2 elements',
    });
  });

  it('answers in the language chosen, French otherwise', () => {
    expect(defaultLanguage()).toBe('fr');
    choose({ OAM_DEFAULT_LANGUAGE: 'pt' });
    expect(defaultLanguage()).toBe('pt');
    choose({ OAM_DEFAULT_LANGUAGE: 'xx' });
    expect(defaultLanguage()).toBe('fr');
  });

  it('keeps the usual rush hours, and follows other hours, days and factors', () => {
    const at = (day: string, mode?: 'motorcycle') =>
      congestionMultiplier(new Date(`${day}T08:00:00Z`), 'UTC', mode);
    const [friday, sunday] = ['2027-01-08', '2027-01-10'];
    expect(at(friday)).toBe(1);
    choose({ OAM_TRAFFIC_PROFILE: 'urban' });
    expect([at(friday), at(friday, 'motorcycle'), at(sunday)]).toEqual([
      1.35, 1.15, 1,
    ]);
    // The weekend of Algiers or Cairo.
    choose({
      OAM_TRAFFIC_PROFILE: 'urban',
      OAM_RUSH_DAYS: 'sun,mon,tue,wed,thu',
      OAM_RUSH_FACTOR: '1.6',
    });
    expect([at(friday), at(sunday)]).toEqual([1, 1.6]);
    choose({ OAM_TRAFFIC_PROFILE: 'urban', OAM_RUSH_HOURS: '16:00-18:00' });
    expect(at(friday)).toBe(1);
  });

  it.each(['8-9', '09:00-08:00', '07:75-09:00', '07:00-25:00', '07:00'])(
    'refuses "%s" as rush hours',
    (raw) => {
      expect(() => checkSetting('OAM_RUSH_HOURS', raw)).toThrow('use times');
    },
  );

  it('does not serve a list found with the previous radius', () => {
    const query = { near: { latitude: 12.6, longitude: -8 }, limit: 20 };
    const before = placeListCacheKey(query);
    choose({ OAM_DEFAULT_RADIUS_METERS: '2000' });
    expect(placeListCacheKey(query)).not.toBe(before);
  });

  it('names the source of the boundaries of each country, as text only', () => {
    const page = legalPage('fr', [
      { name: 'Mali', boundarySource: 'IGM <b>, via OCHA (CC BY-IGO)' },
      { name: 'Togo', boundarySource: null },
    ]);
    expect(page).toContain('Mali — IGM &#60;b&#62;, via OCHA (CC BY-IGO)');
    expect(page).not.toContain('Togo —');
    expect(legalPage('fr')).not.toContain('pays par pays');
  });

  it('names the operator on the legal page, as text only', () => {
    expect(legalPage('en')).not.toContain('Operator of this service');
    choose({
      OAM_OPERATOR_NAME: '<script>alert(1)</script>',
      OAM_OPERATOR_CONTACT: 'contact@example.org',
    });
    const page = legalPage('fr');
    expect(page).toContain('Exploitant de ce service');
    expect(page).not.toContain('<script>');
    expect(page).toContain('href="mailto:contact@example.org"');
  });

  it.each(['javascript:alert(1)', 'data:text/html,x', 'example.org'])(
    'refuses "%s" as a contact',
    (raw) => {
      expect(() => checkSetting('OAM_OPERATOR_CONTACT', raw)).toThrow();
      process.env.OAM_OPERATOR_CONTACT = raw;
      expect(legalPage('en')).not.toContain('Operator of this service');
    },
  );
});
