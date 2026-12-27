import { Inject, Injectable } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { and, eq, inArray, isNotNull } from 'drizzle-orm';
import type { FleetDriver } from '@contract';
import type { Database } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { drivers, rides, users, vehicles } from '../db/schema.js';
import { ENGAGED } from '../domain/ride-state.js';
import { LiveService } from '../live/live.service.js';

@Injectable()
export class FleetService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly live: LiveService,
  ) {}

  async online(): Promise<FleetDriver[]> {
    const rows = await this.db
      .select({
        id: drivers.userId,
        name: users.name,
        kind: vehicles.kind,
        plate: vehicles.plate,
        simulated: drivers.simulated,
        position: drivers.position,
        heading: drivers.heading,
        speed: drivers.speed,
        at: drivers.positionAt,
        rideId: rides.id,
        code: rides.code,
        status: rides.status,
      })
      .from(drivers)
      .innerJoin(users, eq(users.id, drivers.userId))
      .innerJoin(vehicles, eq(vehicles.driverId, drivers.userId))
      .leftJoin(
        rides,
        and(eq(rides.driverId, drivers.userId), inArray(rides.status, [...ENGAGED])),
      )
      .where(and(eq(drivers.online, true), isNotNull(drivers.position)))
      .orderBy(users.name);
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      kind: row.kind,
      plate: row.plate,
      simulated: row.simulated,
      position: {
        ...row.position!,
        heading: row.heading,
        speed: row.speed,
        at: row.at!.toISOString(),
      },
      ride: row.rideId ? { id: row.rideId, code: row.code!, status: row.status! } : null,
    }));
  }

  /** La carte de la console, seulement quand quelqu'un la regarde. */
  @Interval(2_000)
  async broadcast(): Promise<void> {
    if (this.live.watched) this.live.fleet(await this.online());
  }
}
