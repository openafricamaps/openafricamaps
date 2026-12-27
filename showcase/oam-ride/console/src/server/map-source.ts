import 'server-only';
import type { MapSource } from '@/components/map/city-map';
import { config } from './config';

/** L'adresse et la clé publiques : tout le reste passe par l'API d'OAM-Ride. */
export const mapSource = (): MapSource => ({ url: config().OAM_PUBLIC_URL, key: config().OAM_PUBLIC_KEY });
