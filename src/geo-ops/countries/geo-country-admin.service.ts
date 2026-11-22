import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { CountryStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { resolveIso3 } from '../boundaries/iso-codes';
import { africanCountry } from '../catalog/africa-countries';
import { SAFE_OSM_REGION_REGEX } from '../dto/geo-ops.dto';
import { parseSchedule } from '../schedule/update-schedule';
import { findCountryOrFail } from './country.lookup';

export interface CreateCountryInput {
  code: string;
  /** Defaults to the catalogue name. */
  name?: string;
  iso3?: string;
  /** Geofabrik path, e.g. "africa/mali". Defaults to the catalogue. */
  osmRegion?: string;
  timezone?: string;
  /** manual | daily | weekly | monthly | cron. Null = installation default. */
  updateSchedule?: string | null;
}

/** Adds countries to the installation and changes their settings. */
@Injectable()
export class GeoCountryAdminService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Adds a country. It starts PENDING: it has no data until its first import,
   * and the public API does not serve it.
   */
  async createCountry(input: CreateCountryInput) {
    const code = input.code.trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(code)) {
      throw new BadRequestException(
        'The country code must be ISO 3166-1 alpha-2, e.g. "ML".',
      );
    }
    const known = africanCountry(code);
    const osmRegion = input.osmRegion?.trim() || known?.geofabrik;
    const name = input.name?.trim() || known?.name;
    if (!osmRegion || !name) {
      throw new BadRequestException(
        `${code} is not in the African catalogue: give its name and its Geofabrik region (e.g. "africa/mali").`,
      );
    }
    if (!SAFE_OSM_REGION_REGEX.test(osmRegion)) {
      throw new BadRequestException(
        `The region must be a valid Geofabrik path such as "africa/mali", got "${osmRegion}".`,
      );
    }

    const existing = await this.prisma.country.findUnique({ where: { code } });
    if (existing) {
      throw new ConflictException(
        `${existing.name} (${code}) is already installed.`,
      );
    }

    return this.prisma.country.create({
      data: {
        code,
        name,
        iso3:
          input.iso3?.trim().toUpperCase() || known?.iso3 || resolveIso3(code),
        osmRegion,
        timezone: input.timezone?.trim() || known?.timezone || null,
        defaultLocale: known?.defaultLocale || null,
        region: known?.region || null,
        updateSchedule: validSchedule(input.updateSchedule),
        status: CountryStatus.PENDING,
      },
    });
  }

  /**
   * Shows or hides a country in the public API. Data is kept: the switch is
   * reversible. A country never imported goes back to PENDING, not READY.
   */
  async setEnabled(countryId: string, enabled: boolean) {
    const country = await findCountryOrFail(this.prisma, countryId);
    return this.prisma.country.update({
      where: { id: country.id },
      data: {
        status: !enabled
          ? CountryStatus.DISABLED
          : country.lastImportedAt
            ? CountryStatus.READY
            : CountryStatus.PENDING,
      },
    });
  }

  /** Sets the update schedule of a country; null returns to the default. */
  async setSchedule(countryId: string, schedule: string | null) {
    const country = await findCountryOrFail(this.prisma, countryId);
    return this.prisma.country.update({
      where: { id: country.id },
      data: { updateSchedule: validSchedule(schedule) },
    });
  }

  /** Removes a country and all its data (areas, localities, streets, places). */
  async removeCountry(countryId: string) {
    const country = await findCountryOrFail(this.prisma, countryId);
    // geo_names points at entities by id without a foreign key: clean it
    // before the cascade removes the entities themselves.
    await this.prisma.$transaction([
      this.prisma.$executeRaw`
        DELETE FROM geo_names n
         WHERE (n."entityType" = 'COUNTRY' AND n."entityId" = ${country.id})
            OR (n."entityType" = 'ADMIN_AREA' AND n."entityId" IN
                 (SELECT id FROM admin_area WHERE "countryId" = ${country.id}))
            OR (n."entityType" = 'LOCALITY' AND n."entityId" IN
                 (SELECT id FROM localities WHERE "countryId" = ${country.id}))`,
      this.prisma.country.delete({ where: { id: country.id } }),
    ]);
    return country;
  }
}

function validSchedule(raw: string | null | undefined): string | null {
  const value = raw?.trim();
  if (!value) return null;
  try {
    parseSchedule(value);
  } catch (error) {
    throw new BadRequestException((error as Error).message);
  }
  return value.toLowerCase();
}
