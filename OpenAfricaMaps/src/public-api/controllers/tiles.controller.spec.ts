import * as fs from 'fs';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { once } from 'node:events';
import { get as httpGet, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ExecutionContext, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { PublicExceptionFilter } from '../filters/public-exception.filter';
import { ApiKeyGuard, type PublicRequest } from '../guards/api-key.guard';
import { PublicApiError } from '../public-api.errors';
import { BasemapReader } from '../maps/basemap.reader';
import { MapsService } from '../maps/maps.service';
import { PublicTilesController } from './tiles.controller';

jest.mock('fs', () => {
  const actual = jest.requireActual<typeof fs>('fs');
  return { ...actual, createReadStream: jest.fn(actual.createReadStream) };
});

const PATH = '/maps/tiles/basemap.pmtiles';
/** Larger than what the sockets hold: the client leaves before the end. */
const SIZE = 30_000_000;

describe('PublicTilesController, whole basemap', () => {
  const opened = jest.mocked(fs.createReadStream);
  let root: string;
  let app: INestApplication;
  let found: () => Promise<void> = () => Promise.resolve();

  beforeAll(async () => {
    root = mkdtempSync(join(tmpdir(), 'oam-tiles-'));
    const path = join(root, 'basemap.pmtiles');
    writeFileSync(path, Buffer.alloc(SIZE, 'a'));

    const module = await Test.createTestingModule({
      controllers: [PublicTilesController],
      providers: [
        {
          provide: BasemapReader,
          useValue: {
            fileInfo: () =>
              found().then(() => ({ path, size: SIZE, version: 'v1' })),
          },
        },
        { provide: MapsService, useValue: {} },
      ],
    })
      .overrideGuard(ApiKeyGuard)
      .useValue({
        canActivate: (context: ExecutionContext) => {
          const req = context.switchToHttp().getRequest<PublicRequest>();
          const key = req.headers.authorization?.slice(7) ?? null;
          if (key === 'revoked') throw PublicApiError.notFound('No such key');
          req.apiContext = {
            requestId: 'req_test',
            callerId: 'test',
            presentedKey: key,
            addressKey: null,
          };
          return true;
        },
      })
      .compile();
    app = module.createNestApplication();
    app.useGlobalFilters(new PublicExceptionFilter());
    await app.listen(0, '127.0.0.1');
  });

  afterAll(async () => {
    await app.close();
    rmSync(root, { recursive: true, force: true });
  });

  beforeEach(() => opened.mockClear());

  it('sends the bytes asked for', async () => {
    const response = await request(app.getHttpServer() as Server)
      .get(PATH)
      .set('Range', 'bytes=10-19')
      .expect(206);
    expect(response.headers['content-range']).toBe(`bytes 10-19/${SIZE}`);
    expect(response.headers['content-length']).toBe('10');
  });

  it('lets a CDN keep only the answers given without a key, never an error', async () => {
    const ask = (headers: Record<string, string>) =>
      request(app.getHttpServer() as Server)
        .get(PATH)
        .set({ Range: 'bytes=0-9', ...headers });

    const open = await ask({}).expect(206);
    expect(open.headers['cache-control']).toMatch(/^public, max-age=3600/);

    const keyed = await ask({ Authorization: 'Bearer pk' }).expect(206);
    expect(keyed.headers['cache-control']).toMatch(/^private, max-age=3600/);
    expect(keyed.headers.vary).toContain('Authorization');

    const refused = await ask({ Authorization: 'Bearer revoked' }).expect(404);
    expect(refused.headers['cache-control']).toBe('no-store');

    const beyond = await ask({ Range: `bytes=${SIZE}-` }).expect(416);
    expect(beyond.headers['cache-control']).toBe('no-store');
  });

  it.each([
    ['the whole file', {}],
    ['a range', { Range: 'bytes=0-' }],
  ])(
    'closes the file when the client leaves during %s',
    async (_name, headers) => {
      const { port } = (app.getHttpServer() as Server).address() as AddressInfo;
      await new Promise<void>((left) => {
        const client = httpGet(
          { host: '127.0.0.1', port, path: PATH, headers, agent: false },
          (response) => {
            response.on('error', () => undefined);
            response.once('data', () => {
              client.destroy();
              left();
            });
          },
        );
        client.on('error', () => undefined);
      });

      const file = opened.mock.results[0].value as fs.ReadStream;
      const deadline = Date.now() + 3000;
      while (!file.closed && Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      expect(file.closed).toBe(true);
      expect(file.bytesRead).toBeLessThan(SIZE);
    },
  );

  it('opens nothing for a client already gone', async () => {
    const server = app.getHttpServer() as Server;
    const { port } = server.address() as AddressInfo;
    const answered = new Promise<ServerResponse>((resolve) =>
      server.once('request', (_req, res: ServerResponse) => resolve(res)),
    );
    const handled = new Promise<void>((resolve) => {
      found = async () => {
        client.destroy();
        const res = await answered;
        if (!res.destroyed) await once(res, 'close');
        setTimeout(resolve, 50);
      };
    });
    const client = httpGet({ host: '127.0.0.1', port, path: PATH });
    client.on('error', () => undefined);

    await handled;
    found = () => Promise.resolve();
    expect(opened).not.toHaveBeenCalled();
  });
});
