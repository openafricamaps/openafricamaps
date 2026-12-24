import { Test } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import { ApiKeysService } from './api-keys.service';
import { ConsoleOverviewService } from './console-overview.service';

describe('ConsoleOverviewService', () => {
  // Built by Nest on purpose: the bug was in how the dependency was injected.
  it('reads the counters from the database it is given', async () => {
    const prisma = {
      country: { findMany: jest.fn().mockResolvedValue([{ status: 'READY' }]) },
      place: {
        count: jest.fn((args?: unknown) => Promise.resolve(args ? 2 : 23036)),
      },
      geoJob: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const apiKeys = {
      usageReport: jest.fn().mockResolvedValue({
        days: [],
        byDomain: {},
        totals: { requests: 0, units: 0, errors: 0 },
      }),
      listKeys: jest.fn().mockResolvedValue([]),
    };
    const module = await Test.createTestingModule({
      providers: [
        ConsoleOverviewService,
        { provide: PrismaService, useValue: prisma },
        { provide: ApiKeysService, useValue: apiKeys },
      ],
    }).compile();

    const { kpis } = await module.get(ConsoleOverviewService).getOverview();

    expect(kpis).toMatchObject({
      countriesInstalled: 1,
      countriesReady: 1,
      placesTotal: 23036,
      customPlacesTotal: 2,
    });
  });
});
