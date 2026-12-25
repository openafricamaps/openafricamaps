import { enabledProfiles } from '../geo-ops/routing/osrm-datasets';
import {
  DEFAULT_SCHEDULE,
  DEFAULT_WINDOW,
  parseSchedule,
  parseWindow,
} from '../geo-ops/schedule/update-schedule';
import { configuredProvider } from '../tools/basemap-meta';

interface EditableSetting {
  /** What the service does when neither the administration nor .env says. */
  fallback: string;
  /** Throws, with a message for the operator, when the value is not usable. */
  check: (value: string) => unknown;
}

/**
 * Settings of `.env` that the administration can change without a restart.
 * Secrets, addresses, ports and everything read before the database answers
 * stay in `.env` only.
 */
export const EDITABLE_SETTINGS = {
  OAM_BASEMAP_PROVIDER: { fallback: 'protomaps', check: configuredProvider },
  OAM_TILES_AFTER_IMPORT: { fallback: 'true', check: oneOf('true', 'false') },
  OAM_UPDATE_SCHEDULE: { fallback: DEFAULT_SCHEDULE, check: parseSchedule },
  OAM_UPDATE_WINDOW: { fallback: DEFAULT_WINDOW, check: parseWindow },
  OAM_PROFILES: { fallback: 'car,moto', check: profilesWithCar },
  OAM_ROUTING_AFTER_IMPORT: { fallback: 'true', check: oneOf('true', 'false') },
  OAM_TRAFFIC_PROFILE: { fallback: 'off', check: oneOf('off', 'urban') },
  OAM_ETA_FACTOR: { fallback: '1', check: numberBetween(0.5, 3) },
  OAM_RATE_LIMIT_PER_MINUTE: {
    fallback: '600',
    check: integerBetween(0, 1_000_000),
  },
} satisfies Record<string, EditableSetting>;

export type EditableSettingName = keyof typeof EDITABLE_SETTINGS;
export const EDITABLE_SETTING_NAMES = Object.keys(
  EDITABLE_SETTINGS,
) as EditableSettingName[];

export const isEditable = (name: string): name is EditableSettingName =>
  Object.hasOwn(EDITABLE_SETTINGS, name);

/** Throws when `value` cannot be used for this setting. */
export function checkSetting(name: EditableSettingName, value: string): void {
  if (!value.trim()) throw new Error('an empty value is not allowed');
  EDITABLE_SETTINGS[name].check(value);
}

/** The car engine also answers for the modes without an engine of their own. */
function profilesWithCar(value: string): void {
  if (!enabledProfiles(value).includes('car')) {
    throw new Error('"car" cannot be removed');
  }
}

function oneOf(...allowed: string[]) {
  return (value: string) => {
    if (!allowed.includes(value)) {
      throw new Error(`use ${allowed.join(' or ')}`);
    }
  };
}

function numberBetween(min: number, max: number) {
  return (value: string) => {
    const number = Number(value);
    if (!(number >= min && number <= max)) {
      throw new Error(`use a number from ${min} to ${max}`);
    }
  };
}

function integerBetween(min: number, max: number) {
  return (value: string) => {
    if (!/^\d+$/.test(value) || Number(value) < min || Number(value) > max) {
      throw new Error(`use a whole number from ${min} to ${max}`);
    }
  };
}
