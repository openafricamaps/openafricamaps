import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { CountryStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { resolveIso3 } from '../boundaries/iso-codes';
import { findCountryOrFail } from './country.lookup';

/** Pays du périmètre : création et activation. */
@Injectable()
export class GeoCountryAdminService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Ajoute un pays au périmètre.
   *
   * Le pays est créé en `COMING_SOON` et NON activé : il ne contient encore
   * aucune donnée, et le servir par l'API publique afficherait une carte vide.
   * L'activation est la dernière étape de l'import, conditionnée à des données
   * réellement présentes.
   */
  async createCountry(input: {
    code: string;
    name: string;
    iso3?: string;
    osmRegion?: string;
    timezone?: string;
  }) {
    const code = input.code.trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(code)) {
      throw new BadRequestException(
        'Le code pays doit être un ISO 3166-1 alpha-2, par exemple « ML ».',
      );
    }

    const existing = await this.prisma.country.findUnique({ where: { code } });
    if (existing) {
      throw new ConflictException(
        `Le pays « ${existing.name} » (${code}) est déjà configuré.`,
      );
    }

    return this.prisma.country.create({
      data: {
        code,
        name: input.name.trim(),
        iso3: input.iso3?.trim().toUpperCase() || resolveIso3(code),
        // Défaut sur le code en minuscules : correct pour « ml », faux pour la
        // Côte d'Ivoire (« ivory-coast »). D'où le champ explicite.
        osmRegion: input.osmRegion?.trim() || code.toLowerCase(),
        timezone: input.timezone?.trim() || null,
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
}
