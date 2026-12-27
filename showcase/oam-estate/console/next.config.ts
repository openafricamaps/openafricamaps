import type { NextConfig } from 'next';

const config: NextConfig = {
  // Le paquet autonome sert à l'image Docker. Ailleurs, ses liens symboliques
  // demandent des droits que Windows ne donne pas.
  output: process.env.STANDALONE === '1' ? 'standalone' : undefined,
  poweredByHeader: false,
  // Pas de consignes d'agent écrites dans le projet à chaque démarrage.
  agentRules: false,
  experimental: { agentUpgrade: false },
  turbopack: { root: import.meta.dirname },
};

export default config;
