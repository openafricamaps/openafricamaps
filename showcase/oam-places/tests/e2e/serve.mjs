// Prépare une base neuve, ouvre le relais vers OpenAfricaMaps, lance le site.
import { execFileSync, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createServer, request as http } from 'node:http';
import { request as https } from 'node:https';
import pg from 'pg';

if (existsSync('.env')) process.loadEnvFile('.env');
const PORT = Number(process.env.E2E_PORT ?? 4110);
const RELAY_PORT = PORT + 1;
const DATABASE = `oam_places_e2e_${PORT}`;
const upstream = new URL(process.env.OAM_URL ?? 'http://localhost:3005/v1');

const database = new URL(process.env.DATABASE_URL ?? 'postgres://oam_places:oam_places@localhost:5541/oam_places'); // gitleaks:allow (base locale)
const admin = new pg.Client({ connectionString: Object.assign(new URL(database), { pathname: '/postgres' }).href });
await admin.connect();
await admin.query(`drop database if exists ${DATABASE} with (force)`);
await admin.query(`create database ${DATABASE}`);
await admin.end();
database.pathname = `/${DATABASE}`;

const env = {
  ...process.env,
  DATABASE_URL: database.href,
  APP_URL: `http://localhost:${PORT}`,
  BETTER_AUTH_SECRET: 'secret-des-parcours-playwright-0123456789',
  DEMO_PASSWORD: 'guide-de-demo',
  // Le serveur passe par le relais ; la carte du navigateur va droit au service.
  OAM_PUBLIC_URL: upstream.href,
  E2E: '1',
};
execFileSync(process.execPath, ['scripts/migrate.mjs'], { env, stdio: 'inherit' });
execFileSync(process.execPath, ['--import', 'tsx', '--conditions=react-server', 'scripts/seed.ts'], { env, stdio: 'inherit' });

let down = false;
const relay = createServer((incoming, outgoing) => {
  if (incoming.url === '/__couper' || incoming.url === '/__retablir') {
    down = incoming.url === '/__couper';
    outgoing.end('ok');
    return;
  }
  if (down) {
    incoming.socket.destroy();
    return;
  }
  const forward = (upstream.protocol === 'https:' ? https : http)(
    { host: upstream.hostname, port: upstream.port, path: incoming.url, method: incoming.method, headers: { ...incoming.headers, host: upstream.host } },
    (answer) => {
      outgoing.writeHead(answer.statusCode ?? 502, answer.headers);
      answer.pipe(outgoing);
    },
  );
  forward.on('error', () => outgoing.destroy());
  incoming.pipe(forward);
});
await new Promise((resolve) => relay.listen(RELAY_PORT, resolve));

const site = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', String(PORT)], {
  env: { ...env, OAM_URL: `http://localhost:${RELAY_PORT}${upstream.pathname}` },
  stdio: 'inherit',
});
site.on('exit', (code) => process.exit(code ?? 0));
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => site.kill());
