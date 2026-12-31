import {
  BadRequestException,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  checkSetting,
  EDITABLE_SETTING_NAMES,
  EDITABLE_SETTINGS,
  isEditable,
  type EditableSettingName,
  type SettingRule,
} from './editable-settings';
import {
  DISABLED_FEATURES,
  disabledFeatures,
  SWITCHABLE_FEATURES,
  type SwitchableFeature,
} from './features';
import { isChosen, setting, applyChosen } from './runtime-settings';

/** The API, the worker and every other instance follow a change within this time. */
const REFRESH_MS = 10_000;

export interface SettingView {
  value: string;
  /** Where the value comes from. */
  source: 'admin' | 'env' | 'default';
  /** The value that applies once the choice of the administration is removed. */
  initial: string;
  /** The values accepted. */
  rule: SettingRule;
}

export interface SettingsView {
  settings: Record<EditableSettingName, SettingView>;
  features: Record<SwitchableFeature, boolean>;
}

export interface SettingsChange {
  /** `null` goes back to `.env`. */
  settings?: Record<string, string | null>;
  features?: Record<string, boolean>;
}

/** Keeps the settings chosen in the administration, and applies them. */
@Injectable()
export class SettingsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SettingsService.name);
  private timer?: NodeJS.Timeout;
  private lastProblem = '';

  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit(): Promise<void> {
    await this.refresh();
    this.timer = setInterval(() => void this.refresh(), REFRESH_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /** Reads the table again. When it cannot be read, the last values stay. */
  async refresh(): Promise<void> {
    try {
      const rows = await this.prisma.setting.findMany();
      const problems: string[] = [];
      const usable = rows.filter(({ name, value }) => {
        const problem = problemWith(name, value);
        if (problem) problems.push(`${name}: ${problem}`);
        return !problem;
      });
      applyChosen(new Map(usable.map((row) => [row.name, row.value])));
      this.report(
        problems.length ? `Settings ignored: ${problems.join('; ')}` : '',
      );
    } catch (error) {
      this.report(
        isMissingTable(error)
          ? 'The settings table is missing: only .env applies until the database is migrated.'
          : `Settings not read, the last known ones stay: ${String(error)}`,
      );
    }
  }

  view(): SettingsView {
    const off = disabledFeatures();
    return {
      settings: Object.fromEntries(
        EDITABLE_SETTING_NAMES.map((name) => [name, viewOf(name)]),
      ) as SettingsView['settings'],
      features: Object.fromEntries(
        SWITCHABLE_FEATURES.map((feature) => [feature, !off.includes(feature)]),
      ) as SettingsView['features'],
    };
  }

  /** Applies every change, or none when one of them is refused. */
  async change({
    settings = {},
    features = {},
  }: SettingsChange): Promise<SettingsView> {
    const changes = Object.entries(settings).map(([name, value]) => {
      const problem = !isEditable(name)
        ? 'this setting cannot be changed here'
        : value !== null && problemWith(name, value);
      if (problem) throw new BadRequestException(`${name}: ${problem}.`);
      return { name, value };
    });
    for (const name of Object.keys(features)) {
      if (!(SWITCHABLE_FEATURES as readonly string[]).includes(name)) {
        throw new BadRequestException(
          `${name}: this feature cannot be switched.`,
        );
      }
    }
    try {
      await this.prisma.$transaction(async (tx) => {
        if (Object.keys(features).length > 0) {
          const row = await tx.setting.findUnique({
            where: { name: DISABLED_FEATURES },
          });
          const off = new Set<string>(disabledFeatures(row?.value ?? ''));
          for (const [name, on] of Object.entries(features)) {
            if (on) off.delete(name);
            else off.add(name);
          }
          changes.push({
            name: DISABLED_FEATURES,
            value: off.size > 0 ? [...off].join(',') : null,
          });
        }
        for (const { name, value } of changes) {
          if (value === null) await tx.setting.deleteMany({ where: { name } });
          else {
            await tx.setting.upsert({
              where: { name },
              create: { name, value },
              update: { value },
            });
          }
        }
      });
    } catch (error) {
      if (!isMissingTable(error)) throw error;
      throw new ServiceUnavailableException(
        'The settings table is missing: migrate the database first (pnpm db:migrate).',
      );
    }
    await this.refresh();
    return this.view();
  }

  /** Once per problem, not every ten seconds. */
  private report(problem: string): void {
    if (problem && problem !== this.lastProblem) this.logger.warn(problem);
    this.lastProblem = problem;
  }
}

function viewOf(name: EditableSettingName): SettingView {
  const { fallback, rule } = EDITABLE_SETTINGS[name];
  const fromEnv = process.env[name]?.trim();
  const initial = fromEnv || fallback;
  return {
    value: setting(name)?.trim() || fallback,
    source: isChosen(name) ? 'admin' : fromEnv ? 'env' : 'default',
    initial,
    rule,
  };
}

/** Why a row cannot be applied, or an empty text. */
function problemWith(name: string, value: string): string {
  if (name === DISABLED_FEATURES) return '';
  if (!isEditable(name)) return 'unknown setting';
  try {
    checkSetting(name, value);
    return '';
  } catch (error) {
    return (error as Error).message.replace(/\.$/, '');
  }
}

const isMissingTable = (error: unknown): boolean =>
  (error as { code?: string } | null)?.code === 'P2021';
