import { Injectable } from '@nestjs/common';

const MAX_TRACKED_ROUTES = 200;
const DURATION_BUCKETS = [
  0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10,
] as const;

interface HistogramState {
  counts: number[]; // one per bucket + +Inf
  sum: number;
  total: number;
}

@Injectable()
export class MetricsService {
  private readonly requestCounts = new Map<string, number>();
  private readonly trackedRoutes = new Set<string>();
  private readonly durationHistograms = new Map<string, HistogramState>();

  recordRequest(
    method: string,
    rawRoute: string,
    status: number,
    durationSeconds: number,
  ): void {
    const cleanMethod = sanitizeLabel(method.toUpperCase());
    const route = this.normalizeTrackedRoute(normalizeRoutePath(rawRoute));
    const statusStr = String(status);

    const reqKey = `${cleanMethod}\0${route}\0${statusStr}`;
    this.requestCounts.set(reqKey, (this.requestCounts.get(reqKey) ?? 0) + 1);

    const histKey = `${cleanMethod}\0${route}`;
    let hist = this.durationHistograms.get(histKey);
    if (!hist) {
      hist = {
        counts: new Array<number>(DURATION_BUCKETS.length + 1).fill(0),
        sum: 0,
        total: 0,
      };
      this.durationHistograms.set(histKey, hist);
    }

    const sec = Math.max(0, durationSeconds);
    hist.sum += sec;
    hist.total += 1;
    for (let i = 0; i < DURATION_BUCKETS.length; i++) {
      if (sec <= DURATION_BUCKETS[i]) {
        hist.counts[i] += 1;
      }
    }
    hist.counts[DURATION_BUCKETS.length] += 1;
  }

  renderPrometheus(): string {
    const lines: string[] = [];

    lines.push(
      '# HELP oam_http_requests_total Total HTTP requests handled by OpenAfricaMaps',
    );
    lines.push('# TYPE oam_http_requests_total counter');
    for (const [key, count] of [...this.requestCounts.entries()].sort()) {
      const [method, route, status] = key.split('\0');
      lines.push(
        `oam_http_requests_total{method="${method}",route="${route}",status="${status}"} ${count}`,
      );
    }

    lines.push(
      '# HELP oam_http_request_duration_seconds HTTP request duration in seconds',
    );
    lines.push('# TYPE oam_http_request_duration_seconds histogram');
    for (const [key, hist] of [...this.durationHistograms.entries()].sort()) {
      const [method, route] = key.split('\0');
      for (let i = 0; i < DURATION_BUCKETS.length; i++) {
        lines.push(
          `oam_http_request_duration_seconds_bucket{method="${method}",route="${route}",le="${DURATION_BUCKETS[i]}"} ${hist.counts[i]}`,
        );
      }
      lines.push(
        `oam_http_request_duration_seconds_bucket{method="${method}",route="${route}",le="+Inf"} ${hist.counts[DURATION_BUCKETS.length]}`,
      );
      lines.push(
        `oam_http_request_duration_seconds_sum{method="${method}",route="${route}"} ${hist.sum.toFixed(6)}`,
      );
      lines.push(
        `oam_http_request_duration_seconds_count{method="${method}",route="${route}"} ${hist.total}`,
      );
    }

    const mem = process.memoryUsage();
    lines.push('# HELP oam_process_uptime_seconds Process uptime in seconds');
    lines.push('# TYPE oam_process_uptime_seconds gauge');
    lines.push(`oam_process_uptime_seconds ${process.uptime().toFixed(3)}`);

    lines.push(
      '# HELP oam_process_memory_rss_bytes Resident set size in bytes',
    );
    lines.push('# TYPE oam_process_memory_rss_bytes gauge');
    lines.push(`oam_process_memory_rss_bytes ${mem.rss}`);

    return `${lines.join('\n')}\n`;
  }

  private normalizeTrackedRoute(route: string): string {
    if (this.trackedRoutes.has(route)) return route;
    if (this.trackedRoutes.size < MAX_TRACKED_ROUTES) {
      this.trackedRoutes.add(route);
      return route;
    }
    return 'other';
  }
}

export function normalizeRoutePath(raw: string): string {
  const withoutQuery = raw.split('?')[0] || '/';
  return sanitizeLabel(
    withoutQuery
      .replace(/\/\d+/g, '/:n')
      .replace(/\/[0-9a-f]{8}-[0-9a-f-]{27}/gi, '/:id'),
  );
}

function sanitizeLabel(value: string): string {
  return value
    .replaceAll('\\', '\\\\')
    .replaceAll('"', '\\"')
    .replaceAll('\n', '\\n')
    .replaceAll('\r', '');
}
