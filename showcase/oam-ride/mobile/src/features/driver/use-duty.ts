import type { Line } from '@contract';
import { RouteDrive } from '@openafricamaps/react-native';
import { useEffect } from 'react';
import { create } from 'zustand';
import { config } from '@/lib/config';
import { whenConnected } from '@/lib/live';
import { useHere, type Fix } from '@/lib/location';
import { flushTrack, pushPosition, restoreTrack } from '@/lib/track';
import { useUser } from '@/state/session';

/** Arrêté, un téléphone ne donne plus de position. Le central, lui, l'attend. */
const HEARTBEAT_MS = 20_000;

/** En ligne, chaque position part au serveur, ou attend le retour du réseau. */
export function useReporting(online: boolean): void {
  const user = useUser();
  const id = user?.id;

  useEffect(() => {
    if (!id) return undefined;
    void restoreTrack(id).then(flushTrack);
    return whenConnected(() => void flushTrack());
  }, [id]);

  useEffect(() => {
    if (!online) return undefined;
    let last = 0;
    const report = (fix: Fix | null, at: number) => {
      if (!fix || at <= last) return;
      last = at;
      pushPosition({ ...fix, at });
    };
    report(useHere.getState().fix, Date.now());
    const stop = useHere.subscribe(({ fix }, before) => {
      if (fix !== before.fix) report(fix, fix?.at ?? 0);
    });
    const timer = setInterval(() => {
      if (Date.now() - last > HEARTBEAT_MS) report(useHere.getState().fix, Date.now());
    }, 5_000);
    return () => {
      stop();
      clearInterval(timer);
    };
  }, [online]);
}

/** « Conduite simulée » : pour essayer l'application assis à un bureau. */
export const useSimulation = create<{ on: boolean; toggle: () => void }>((set) => ({
  on: config.simulate > 0 && config.demoPosition !== null,
  toggle: () => set(({ on }) => ({ on: !on })),
}));

const METERS_PER_SECOND = 11;

/** Fait rouler le véhicule sur le trajet affiché, à la place du GPS. */
export function useSimulatedDrive(route: Line | null): void {
  const on = useSimulation((simulation) => simulation.on) && config.simulate > 0;

  useEffect(() => {
    useHere.setState({ simulated: on });
    return () => useHere.setState({ simulated: false });
  }, [on]);

  useEffect(() => {
    if (!on || !route || route.coordinates.length < 2) return undefined;
    const drive = new RouteDrive(route);
    const speed = METERS_PER_SECOND * config.simulate;
    let meters = 0;
    const timer = setInterval(() => {
      const there = meters >= drive.lengthMeters;
      const { point, heading } = drive.at(meters);
      useHere.setState({
        state: 'on',
        fix: {
          latitude: point.latitude,
          longitude: point.longitude,
          heading,
          speed: there ? 0 : speed,
          accuracy: 5,
          at: Date.now(),
        },
      });
      if (there) clearInterval(timer);
      meters = Math.min(drive.lengthMeters, meters + speed);
    }, 1_000);
    return () => clearInterval(timer);
  }, [on, route]);
}
