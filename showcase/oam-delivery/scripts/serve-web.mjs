// La démonstration web de l'application, sur http://localhost:4302.
//   node scripts/serve-web.mjs              compile puis sert
//   node scripts/serve-web.mjs --no-build   sert la dernière compilation
import { spawnSync } from 'node:child_process';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const PORT = Number(process.env.MOBILE_WEB_PORT ?? 4302);
const mobile = fileURLToPath(new URL('../mobile/', import.meta.url));
const root = join(mobile, 'build', 'web');

if (!process.argv.includes('--no-build')) {
  // Les adresses se donnent à la compilation : API_URL, OAM_URL, OAM_KEY.
  const defines = ['API_URL', 'OAM_URL', 'OAM_KEY']
    .filter((name) => process.env[name])
    .map((name) => `--dart-define=${name}=${process.env[name]}`);
  const { status } = spawnSync(
    'flutter',
    ['build', 'web', '--release', '--no-web-resources-cdn', ...defines],
    { cwd: mobile, stdio: 'inherit', shell: process.platform === 'win32' },
  );
  if (status !== 0) process.exit(status ?? 1);
}
if (!existsSync(join(root, 'index.html'))) {
  console.error('Aucune compilation dans mobile/build/web. Relancez sans --no-build.');
  process.exit(1);
}

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
};

createServer((request, response) => {
  const asked = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
  const file = normalize(join(root, asked.endsWith('/') ? `${asked}index.html` : asked));
  if (!file.startsWith(root + sep) || !existsSync(file) || !statSync(file).isFile()) {
    response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Introuvable.');
    return;
  }
  response.writeHead(200, {
    'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
    'cache-control': 'no-cache',
    'x-content-type-options': 'nosniff',
  });
  createReadStream(file).pipe(response);
}).listen(PORT, () => console.log(`Application web : http://localhost:${PORT}`));
