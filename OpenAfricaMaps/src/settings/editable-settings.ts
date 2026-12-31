import { enabledProfiles } from '../geo-ops/routing/osrm-datasets';
import {
  DEFAULT_SCHEDULE,
  DEFAULT_WINDOW,
  parseSchedule,
  parseWindow,
} from '../geo-ops/schedule/update-schedule';
import { BASEMAP_PROVIDERS, configuredProvider } from '../tools/basemap-meta';
import { SUPPORTED_LANGUAGES } from './languages';
import {
  NUMBER_SETTINGS,
  numberProblem,
  type NumberRule,
  type NumberSettingName,
} from './number-settings';
import { contactLink, MAX_OPERATOR_NAME } from './operator';
import {
  DEFAULT_RUSH_DAYS,
  DEFAULT_RUSH_HOURS,
  parseRushDays,
  parseRushHours,
} from './rush-hours';

/** What the administration needs to draw the right field. */
export type SettingRule =
  | { type: 'number'; min: number; max: number; decimals: boolean }
  | { type: 'choice'; choices: readonly string[] }
  | { type: 'text' };

interface EditableSetting {
  /** What the service does when neither the administration nor .env says. */
  fallback: string;
  rule: SettingRule;
  /** Throws, with a message for the operator, when the value is not usable. */
  check: (value: string) => unknown;
}

const numbers = Object.fromEntries(
  Object.entries(NUMBER_SETTINGS).map(([name, rule]: [string, NumberRule]) => [
    name,
    {
      fallback: String(rule.fallback),
      rule: {
        type: 'number',
        min: rule.min,
        max: rule.max,
        decimals: Boolean(rule.decimals),
      },
      check: (value: string) => {
        const problem = numberProblem(rule, value);
        if (problem) throw new Error(problem);
      },
    },
  ]),
) as Record<NumberSettingName, EditableSetting>;

/**
 * Settings of `.env` that the administration can change without a restart.
 * Secrets, addresses, ports and everything read before the database answers
 * stay in `.env` only.
 */
export const EDITABLE_SETTINGS = {
  ...numbers,
  OAM_BASEMAP_PROVIDER: {
    ...choice('protomaps', ...BASEMAP_PROVIDERS),
    check: configuredProvider,
  },
  OAM_TILES_AFTER_IMPORT: choice('true', 'true', 'false'),
  OAM_UPDATE_SCHEDULE: text(DEFAULT_SCHEDULE, parseSchedule),
  OAM_UPDATE_WINDOW: text(DEFAULT_WINDOW, parseWindow),
  OAM_PROFILES: text('car,moto', profilesWithCar),
  OAM_ROUTING_AFTER_IMPORT: choice('true', 'true', 'false'),
  OAM_TRAFFIC_PROFILE: choice('off', 'off', 'urban'),
  OAM_RUSH_HOURS: text(DEFAULT_RUSH_HOURS, parseRushHours),
  OAM_RUSH_DAYS: text(DEFAULT_RUSH_DAYS, parseRushDays),
  OAM_DEFAULT_LANGUAGE: choice('fr', ...SUPPORTED_LANGUAGES),
  OAM_OPERATOR_NAME: text('', shortName),
  OAM_OPERATOR_CONTACT: text('', reachableContact),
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

function choice(fallback: string, ...choices: string[]): EditableSetting {
  return {
    fallback,
    rule: { type: 'choice', choices },
    check: (value) => {
      if (!choices.includes(value)) {
        throw new Error(`use ${choices.join(' or ')}`);
      }
    },
  };
}

function text(
  fallback: string,
  check: EditableSetting['check'],
): EditableSetting {
  return { fallback, rule: { type: 'text' }, check };
}

function shortName(value: string): void {
  if (value.trim().length > MAX_OPERATOR_NAME) {
    throw new Error(`use at most ${MAX_OPERATOR_NAME} characters`);
  }
}

function reachableContact(value: string): void {
  if (!contactLink(value)) {
    throw new Error('use an email address or a link starting with https://');
  }
}
