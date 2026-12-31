import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { NestExpressApplication } from '@nestjs/platform-express';
import express from 'express';
import request from 'supertest';
import { serveAdminUi } from './admin-ui';
import { configureAdminCors } from './cors';

describe('administration pages', () => {
  const saved = process.env.OAM_ADMIN_UI;
  let dir: string;
  beforeEach(() => {
    delete process.env.OAM_ADMIN_UI;
    dir = mkdtempSync(join(tmpdir(), 'oam-admin-'));
    mkdirSync(join(dir, 'assets'));
    writeFileSync(join(dir, 'index.html'), '<title>Admin</title>');
    writeFileSync(join(dir, 'assets', 'app-1.js'), 'void 0');
  });
  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
    if (saved === undefined) delete process.env.OAM_ADMIN_UI;
    else process.env.OAM_ADMIN_UI = saved;
  });

  function server(from = dir) {
    const app = express();
    const nest = app as unknown as NestExpressApplication;
    configureAdminCors(nest);
    const mounted = serveAdminUi(nest, from);
    app.all('/v1/admin/thing', (_req, res) => void res.json({ ok: true }));
    return { app, mounted };
  }

  it('draws every screen with the same page, never kept by the browser', async () => {
    const { app } = server();
    for (const path of ['/admin', '/admin/', '/admin/pays']) {
      const { text, headers } = await request(app).get(path).expect(200);
      expect(text).toContain('Admin');
      expect(headers['cache-control']).toBe('no-cache');
      expect(headers['content-security-policy']).toContain("script-src 'self'");
      // The map draws in a worker.
      expect(headers['content-security-policy']).toContain("worker-src 'self'");
      expect(headers['content-security-policy']).not.toContain('unsafe');
    }
  });

  it('keeps the files for a year, and says when one is missing', async () => {
    const { app } = server();
    const { headers } = await request(app).get('/admin/assets/app-1.js');
    expect(headers['cache-control']).toContain('immutable');
    await request(app).get('/admin/assets/old.js').expect(404);
    await request(app).get('/admin/assets/..%2f..%2fpackage.json').expect(403);
  });

  it('stays closed when the operator says so, or without the pages', async () => {
    expect(server(join(dir, 'missing')).mounted).toBe(false);
    process.env.OAM_ADMIN_UI = 'false';
    const { app, mounted } = server();
    expect(mounted).toBe(false);
    await request(app).get('/admin').expect(404);
  });

  it('may change settings from its own address, and no other site may', async () => {
    const { app } = server();
    const send = (origin: string) =>
      request(app)
        .post('/v1/admin/thing')
        .set('Host', 'maps.example.org')
        .set('Origin', origin);
    await send('https://maps.example.org').expect(200);
    await send('https://evil.example').expect(403);
    await send('https://maps.example.org.evil.example').expect(403);
    await send('null').expect(403);
  });
});
