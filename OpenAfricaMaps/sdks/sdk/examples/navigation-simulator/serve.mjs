// Serveur statique local, sans dépendance : node serve.mjs [port]
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const dist = resolve(here, '../../dist/esm');
const port = Number(process.argv[2] ?? process.env.PORT ?? 8085);
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
};

if (!existsSync(join(dist, 'index.js'))) {
  console.error('SDK non compilé : lancez `pnpm build:sdk` depuis la racine.');
  process.exit(1);
}

createServer((req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  const [root, path] = pathname.startsWith('/sdk/')
    ? [dist, pathname.slice(5)]
    : [resolve(here), pathname === '/' ? 'index.html' : pathname.slice(1)];
  const file = resolve(root, path);
  const type = TYPES[extname(file)];
  if (
    !type ||
    !file.startsWith(root + sep) ||
    !existsSync(file) ||
    !statSync(file).isFile()
  ) {
    res.writeHead(404).end('Introuvable');
    return;
  }
  res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  createReadStream(file).pipe(res);
}).listen(port, '127.0.0.1', () => {
  console.log(`Simulateur : http://localhost:${port}`);
});
