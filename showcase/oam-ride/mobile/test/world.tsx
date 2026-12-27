import type { DriverCard, Offer, Place, Quote, Ride, Session } from '@contract';
import { QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { queries } from '@/lib/queries';
import { useSession } from '@/state/session';

/** Un faux serveur : la réponse de chaque route, et ce qui lui a été envoyé. */
export type Reply = { status?: number; body: unknown } | 'offline';
export interface Sent {
  method: string;
  path: string;
  body: unknown;
}

export function serve(routes: Record<string, Reply>): Sent[] {
  const sent: Sent[] = [];
  globalThis.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const { pathname } = new URL(String(input));
    const method = init?.method ?? 'GET';
    sent.push({ method, path: pathname, body: init?.body ? JSON.parse(String(init.body)) : null });
    const reply = routes[`${method} ${pathname}`];
    if (reply === undefined) throw new Error(`Route inattendue : ${method} ${pathname}`);
    if (reply === 'offline') throw new TypeError('Network request failed');
    const status = reply.status ?? 200;
    return {
      ok: status < 400,
      status,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => reply.body,
      text: async () => JSON.stringify(reply.body),
    } as Response;
  }) as typeof fetch;
  return sent;
}

export const session = (role: 'client' | 'driver'): Session => ({
  accessToken: 'jeton',
  accessExpiresAt: Date.now() + 600_000,
  refreshToken: 'suite',
  user: { id: `${role}-1`, role, name: 'Oumou Test', phone: '+22370000001', demo: false },
});

export function show(element: ReactElement, role: 'client' | 'driver' | null = 'client') {
  queries.clear();
  useSession.setState({ session: role ? session(role) : null });
  return render(<QueryClientProvider client={queries}>{element}</QueryClientProvider>);
}

const place = (label: string, latitude: number, longitude: number): Place => ({
  label,
  landmark: 'À 40 m au nord de Pharmacie du Fleuve',
  plusCode: 'M256+R7',
  latitude,
  longitude,
});
export const MISSIRA = place('Missira', 12.6597, -7.9893);
export const MOSQUEE = place('Grande Mosquée de Bamako', 12.6459, -7.9936);

const route = {
  type: 'LineString' as const,
  coordinates: [
    [-7.9893, 12.6597],
    [-7.9936, 12.6459],
  ] as [number, number][],
};

export const quote = (): Quote => ({
  pickup: MISSIRA,
  dropoff: MOSQUEE,
  expiresAt: new Date(Date.now() + 600_000).toISOString(),
  options: [
    {
      id: 'devis-moto',
      kind: 'moto',
      distanceMeters: 2_300,
      durationSeconds: 250,
      route,
      fare: { amount: 550, ceiling: 650, night: false, lines: [] },
      pickupSeconds: 240,
      carRoute: false,
    },
    {
      id: 'devis-taxi',
      kind: 'car',
      distanceMeters: 2_400,
      durationSeconds: 300,
      route,
      fare: { amount: 1_150, ceiling: 1_400, night: false, lines: [] },
      pickupSeconds: null,
      carRoute: false,
    },
  ],
});

export const driver = (over: Partial<DriverCard> = {}): DriverCard => ({
  id: 'driver-1',
  name: 'Bakary Traoré',
  phone: '+22370000003',
  rating: 4.8,
  ratingCount: 12,
  vehicle: { kind: 'moto', model: 'TVS Star HLX 125', color: 'Rouge', plate: 'DM 0003 MD' },
  simulated: false,
  ...over,
});

export const ride = (over: Partial<Ride> = {}): Ride => ({
  id: 'course-1',
  code: 'NSXQ',
  status: 'searching',
  kind: 'moto',
  pickup: MISSIRA,
  dropoff: MOSQUEE,
  note: null,
  distanceMeters: 2_300,
  durationSeconds: 250,
  route,
  estimate: 550,
  ceiling: 650,
  price: null,
  drivenMeters: null,
  driver: null,
  client: null,
  driverPosition: null,
  pickupSeconds: null,
  asked: 0,
  rating: null,
  cancelledBy: null,
  cancelReason: null,
  demo: false,
  requestedAt: new Date().toISOString(),
  assignedAt: null,
  arrivedAt: null,
  startedAt: null,
  endedAt: null,
  ...over,
});

export const offer = (over: Partial<Offer> = {}): Offer => ({
  id: 'demande-1',
  rideId: 'course-1',
  kind: 'moto',
  pickup: MISSIRA,
  dropoff: MOSQUEE,
  approachMeters: 900,
  approachSeconds: 180,
  distanceMeters: 2_300,
  durationSeconds: 250,
  estimate: 550,
  note: 'Portail bleu',
  expiresAt: new Date(Date.now() + 20_000).toISOString(),
  ...over,
});
