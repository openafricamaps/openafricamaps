import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { Overview, Stats, VehicleKind } from '@contract';
import { config } from '../config.js';
import type { Database } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { addDays, dayIn } from '../domain/local-time.js';

/** Tout vient de la base. Les courses de démonstration sont comptées, et signalées. */
@Injectable()
export class StatsService {
  constructor(@Inject(DB) private readonly db: Database) {}

  async overview(): Promise<Overview> {
    const zone = config().SERVICE_TIME_ZONE;
    const { rows } = await this.db.execute<Record<string, number | boolean>>(sql`
      select
        (select count(*)::int from drivers where online) as online,
        (select count(*)::int from rides where status in ('assigned', 'arrived', 'in_progress')) as running,
        (select count(*)::int from rides where status = 'searching') as searching,
        (select count(*)::int from drivers where review = 'pending') as pending,
        (select count(distinct driver_id)::int from rides where status in ('assigned', 'arrived', 'in_progress')) as busy,
        (select count(*)::int from rides where (requested_at at time zone ${zone})::date = (now() at time zone ${zone})::date) as today,
        (select count(*)::int from rides where status = 'completed' and (ended_at at time zone ${zone})::date = (now() at time zone ${zone})::date) as completed,
        (select coalesce(sum(price), 0)::int from rides where status = 'completed' and (ended_at at time zone ${zone})::date = (now() at time zone ${zone})::date) as revenue,
        exists (select 1 from rides where demo) as demo`);
    const row = rows[0] as Record<string, number> & { demo: boolean };
    return {
      demo: row.demo,
      now: {
        online: row.online!,
        busy: row.busy!,
        searching: row.searching!,
        running: row.running!,
        pendingDrivers: row.pending!,
      },
      today: { rides: row.today!, completed: row.completed!, revenue: row.revenue! },
    };
  }

  async stats(days: number): Promise<Stats> {
    const zone = config().SERVICE_TIME_ZONE;
    const to = dayIn(zone, new Date());
    const from = addDays(to, 1 - days);
    const local = sql`(requested_at at time zone ${zone})`;
    const inRange = sql`${local}::date between ${from}::date and ${to}::date`;

    const [totals, perDay, hours, kinds, areas] = await Promise.all([
      this.db.execute(sql`
        select count(*)::int as requested,
          count(*) filter (where status = 'completed')::int as completed,
          count(*) filter (where status = 'cancelled')::int as cancelled,
          count(*) filter (where status = 'unserved')::int as unserved,
          coalesce(sum(price) filter (where status = 'completed'), 0)::int as revenue,
          round(avg(price) filter (where status = 'completed'))::int as average_price,
          round(avg(coalesce(driven_meters, distance_meters)) filter (where status = 'completed'))::int as average_meters,
          round(avg(extract(epoch from arrived_at - requested_at)) filter (where arrived_at is not null))::int as average_wait,
          round(avg(stars), 1)::float as average_stars,
          coalesce(bool_or(demo), false) as demo
        from rides where ${inRange}`),
      this.db.execute(sql`
        select to_char(day, 'YYYY-MM-DD') as day,
          count(rides.id) filter (where status = 'completed')::int as completed,
          count(rides.id) filter (where status in ('cancelled', 'unserved'))::int as lost,
          coalesce(sum(price) filter (where status = 'completed'), 0)::int as revenue
        from generate_series(${from}::date, ${to}::date, interval '1 day') as day
        left join rides on ${local}::date = day::date
        group by day order by day`),
      this.db.execute(sql`
        select extract(isodow from ${local})::int - 1 as weekday, extract(hour from ${local})::int as hour, count(*)::int as rides
        from rides where ${inRange} group by 1, 2`),
      this.db.execute(sql`
        select kind, count(*)::int as rides, coalesce(sum(price), 0)::int as revenue
        from rides where ${inRange} and status = 'completed' group by kind order by kind`),
      this.db.execute(sql`
        select pickup_area as name, count(*)::int as rides
        from rides where ${inRange} and pickup_area is not null
        group by pickup_area order by rides desc, name limit 8`),
    ]);
    const total = totals.rows[0] as Record<string, number | null> & { demo: boolean };
    return {
      demo: total.demo,
      from,
      to,
      totals: {
        requested: total.requested!,
        completed: total.completed!,
        cancelled: total.cancelled!,
        unserved: total.unserved!,
        revenue: total.revenue!,
        averagePrice: total.average_price ?? null,
        averageMeters: total.average_meters ?? null,
        averageWaitSeconds: total.average_wait ?? null,
        averageStars: total.average_stars ?? null,
      },
      days: perDay.rows as Stats['days'],
      hours: hours.rows as Stats['hours'],
      kinds: kinds.rows as { kind: VehicleKind; rides: number; revenue: number }[],
      areas: areas.rows as Stats['areas'],
    };
  }
}
