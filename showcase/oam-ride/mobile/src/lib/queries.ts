import type { DriverProfile, Earnings, Offer, Page, Quote, Ride, RideSummary, Place, Point } from '@contract';
import { QueryClient, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { api } from '@/state/session';
import { ApiError, isOffline } from './api';

export const queries = new QueryClient({
  defaultOptions: {
    queries: {
      networkMode: 'always',
      staleTime: 15_000,
      retry: (count, error) => (isOffline(error) || !(error instanceof ApiError)) && count < 2,
    },
    // Une commande ou une étape ne part jamais deux fois, ni plus tard d'elle-même :
    // sans réseau, elle échoue tout de suite et la personne décide.
    mutations: { networkMode: 'always', retry: false },
  },
});

export const keys = {
  active: ['active'] as const,
  ride: (id: string) => ['ride', id] as const,
  history: ['history'] as const,
  offer: ['offer'] as const,
  driver: ['driver'] as const,
  earnings: ['earnings'] as const,
};

export const useActiveRide = () =>
  useQuery({
    queryKey: keys.active,
    queryFn: async () => (await api.get<{ ride: Ride | null }>('/rides/active')).ride,
  });

export const useRide = (id: string | null) =>
  useQuery({
    queryKey: keys.ride(id ?? ''),
    queryFn: () => api.get<Ride>(`/rides/${id}`),
    enabled: id !== null,
  });

export const useHistory = () =>
  useInfiniteQuery({
    queryKey: keys.history,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => api.get<Page<RideSummary>>('/rides', { before: pageParam }),
    getNextPageParam: (page) => page.next,
  });

export const useDriverProfile = () =>
  useQuery({ queryKey: keys.driver, queryFn: () => api.get<DriverProfile>('/driver') });

export const usePendingOffer = (enabled: boolean) =>
  useQuery({
    queryKey: keys.offer,
    queryFn: async () => (await api.get<{ offer: Offer | null }>('/driver/offer')).offer,
    enabled,
  });

export const useEarnings = (week?: string) =>
  useQuery({
    queryKey: [...keys.earnings, week ?? 'now'],
    queryFn: () => api.get<Earnings>('/driver/earnings', { week }),
  });

export type Spot = Point & { name?: string | null };

export const describe = ({ latitude, longitude, name }: Spot) =>
  api.get<Place>('/geo/describe', { latitude, longitude, name });

const spot = ({ latitude, longitude, name }: Spot) => ({ latitude, longitude, name });
export const askQuote = (from: Spot, to: Spot) =>
  api.post<Quote>('/quotes', { from: spot(from), to: spot(to) });

/** Range une course reçue, d'où qu'elle vienne : réponse, ou message du serveur. */
export function keepRide(ride: Ride): void {
  queries.setQueryData(keys.ride(ride.id), ride);
  const running = ['searching', 'assigned', 'arrived', 'in_progress'].includes(ride.status);
  queries.setQueryData(keys.active, (before: Ride | null | undefined) =>
    running ? ride : before?.id === ride.id ? null : before,
  );
  if (!running) {
    void queries.invalidateQueries({ queryKey: keys.history });
    void queries.invalidateQueries({ queryKey: keys.earnings });
  }
}
