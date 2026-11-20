import { GeofenceEventType, WebhookDeliveryStatus } from '@prisma/client';
import { firstValueFrom, take } from 'rxjs';
import type { PrismaService } from '../prisma/prisma.service';
import {
  isPrivateOrLocalHost,
  normalizeGeofenceGeometry,
  signWebhookPayload,
  validateWebhookUrl,
} from './geofence.geometry';
import {
  computeGeofenceTransitions,
  TrackingService,
} from './tracking.service';
import type { GeofenceService, CoveringGeofenceRow } from './geofence.service';
import { WebhookDispatcherService } from './webhook-dispatcher.service';

describe('Geofencing & Fleet Tracking', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('normalizes GeoJSON Polygon into closed MultiPolygon and validates coords', () => {
    const multi = normalizeGeofenceGeometry({
      type: 'Polygon',
      coordinates: [
        [
          [-8.01, 12.63],
          [-7.99, 12.63],
          [-7.99, 12.65],
          [-8.01, 12.65],
        ],
      ],
    });
    expect(multi.type).toBe('MultiPolygon');
    expect(multi.coordinates[0][0]).toHaveLength(5);
    expect(multi.coordinates[0][0][4]).toEqual([-8.01, 12.63]);

    expect(() =>
      normalizeGeofenceGeometry({
        type: 'Polygon',
        coordinates: [
          [
            [-200, 12],
            [-8, 12],
            [-8, 13],
            [-200, 12],
          ],
        ],
      }),
    ).toThrow(/Out-of-range/);
  });

  it('enforces SSRF protection on webhook URLs and signs HMAC payloads', () => {
    expect(isPrivateOrLocalHost('127.0.0.1')).toBe(true);
    expect(isPrivateOrLocalHost('10.0.1.5')).toBe(true);
    expect(isPrivateOrLocalHost('169.254.169.254')).toBe(true);
    expect(isPrivateOrLocalHost('localhost')).toBe(true);
    expect(isPrivateOrLocalHost('hooks.logistics.africa')).toBe(false);

    expect(() =>
      validateWebhookUrl('http://192.168.1.50/hook', false),
    ).toThrow(/private/i);
    expect(
      validateWebhookUrl('https://hooks.logistics.africa/oam', false).hostname,
    ).toBe('hooks.logistics.africa');

    const sig = signWebhookPayload('top-secret', '{"hello":"bamako"}');
    expect(sig).toMatch(/^sha256=[a-f0-9]{64}$/);
  });

  it('evaluates ENTER, DWELL and EXIT state transitions accurately', () => {
    const gfA: CoveringGeofenceRow = {
      id: 'gf_a',
      externalId: 'hub-a',
      name: 'Hub Bamako',
      tags: ['warehouse'],
      dwellSeconds: 120,
      webhookUrl: null,
      webhookSecret: null,
    };
    const gfMap = new Map<string, CoveringGeofenceRow>([['gf_a', gfA]]);

    const t0 = new Date('2026-11-19T10:00:00Z');
    const step1 = computeGeofenceTransitions({
      prevInside: [],
      prevEnteredAt: {},
      prevDwelled: new Set(),
      covering: [gfA],
      exitedMap: new Map(),
      occurredAt: t0,
    });
    expect(step1.transitions.map((t) => t.eventType)).toEqual([
      GeofenceEventType.ENTER,
    ]);
    expect(step1.nextInside).toEqual(['gf_a']);

    // Still inside before dwellSeconds (60 s < 120 s): no new event
    const t1 = new Date('2026-11-19T10:01:00Z');
    const step2 = computeGeofenceTransitions({
      prevInside: step1.nextInside,
      prevEnteredAt: step1.nextEnteredAt,
      prevDwelled: new Set(step1.nextDwelled),
      covering: [gfA],
      exitedMap: new Map(),
      occurredAt: t1,
    });
    expect(step2.transitions).toEqual([]);

    // Dwell threshold reached (180 s >= 120 s)
    const t2 = new Date('2026-11-19T10:03:00Z');
    const step3 = computeGeofenceTransitions({
      prevInside: step2.nextInside,
      prevEnteredAt: step2.nextEnteredAt,
      prevDwelled: new Set(step2.nextDwelled),
      covering: [gfA],
      exitedMap: new Map(),
      occurredAt: t2,
    });
    expect(step3.transitions.map((t) => t.eventType)).toEqual([
      GeofenceEventType.DWELL,
    ]);
    expect(step3.nextDwelled).toEqual(['gf_a']);

    // Exits polygon
    const t3 = new Date('2026-11-19T10:04:00Z');
    const step4 = computeGeofenceTransitions({
      prevInside: step3.nextInside,
      prevEnteredAt: step3.nextEnteredAt,
      prevDwelled: new Set(step3.nextDwelled),
      covering: [],
      exitedMap: gfMap,
      occurredAt: t3,
    });
    expect(step4.transitions.map((t) => t.eventType)).toEqual([
      GeofenceEventType.EXIT,
    ]);
    expect(step4.nextInside).toEqual([]);
  });

  it('dispatches signed webhooks and persists DELIVERED status', async () => {
    const updateMock = jest.fn().mockResolvedValue({});
    const prismaMock = {
      geofenceEvent: { update: updateMock },
    } as unknown as PrismaService;
    const dispatcher = new WebhookDispatcherService(prismaMock);

    const fetchSpy = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue({ ok: true, status: 202 } as Response);

    const res = await dispatcher.dispatch({
      eventId: 'ev_123',
      webhookUrl: 'https://ops.example.org/webhook',
      webhookSecret: 'sec_abc',
      eventType: 'ENTER',
      payload: { eventId: 'ev_123', eventType: 'ENTER' },
    });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [, init] = fetchSpy.mock.calls[0];
    const headers = (init?.headers ?? {}) as Record<string, string>;
    expect(headers['X-OAM-Event']).toBe('geofence.enter');
    expect(headers['X-OAM-Signature']).toMatch(/^sha256=/);
    expect(res.status).toBe(WebhookDeliveryStatus.DELIVERED);
    expect(updateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'ev_123' },
        data: expect.objectContaining({
          webhookStatus: WebhookDeliveryStatus.DELIVERED,
          webhookHttpStatus: 202,
        }),
      }),
    );
  });

  it('emits live position & geofence events on SSE stream', async () => {
    const gfA: CoveringGeofenceRow = {
      id: 'gf_stream',
      externalId: null,
      name: 'Zone Plateau',
      tags: [],
      dwellSeconds: 0,
      webhookUrl: null,
      webhookSecret: null,
    };

    const prismaMock = {
      trackedAsset: {
        findUnique: jest.fn().mockResolvedValue(null),
        upsert: jest.fn().mockResolvedValue({
          id: 'ast_1',
          externalId: 'moto-7',
          name: 'Moto 7',
          kind: 'motorcycle',
        }),
      },
      $executeRaw: jest.fn().mockResolvedValue(1),
      assetPosition: { create: jest.fn().mockResolvedValue({}) },
      geofenceEvent: { create: jest.fn().mockResolvedValue({ id: 'ev_stream' }) },
    } as unknown as PrismaService;

    const geofencesMock = {
      checkPoint: jest.fn().mockResolvedValue([gfA]),
    } as unknown as GeofenceService;
    const webhooksMock = {
      dispatchAsync: jest.fn(),
    } as unknown as WebhookDispatcherService;

    const tracking = new TrackingService(
      prismaMock,
      geofencesMock,
      webhooksMock,
    );
    const nextEventPromise = firstValueFrom(
      tracking.stream$({ assetExternalId: 'moto-7' }).pipe(take(1)),
    );

    const out = await tracking.recordPositions([
      {
        externalId: 'moto-7',
        name: 'Moto 7',
        kind: 'motorcycle',
        latitude: 14.67,
        longitude: -17.43,
      },
    ]);
    expect(out[0].events[0].eventType).toBe(GeofenceEventType.ENTER);

    const msg = await nextEventPromise;
    expect(msg.type).toBe('geofence_event');
  });
});
