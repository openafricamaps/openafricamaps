import {
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
} from 'node:fs';
import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { downloadFile } from './resumable-download';

const FILE = Buffer.from('0123456789'.repeat(1000));
const MODIFIED = 'Wed, 30 Dec 2026 23:53:26 GMT';

describe('Download that goes on after a cut', () => {
  let dir: string;
  let server: Server;
  let url: string;
  let answer: (req: IncomingMessage, res: ServerResponse) => void;
  const ranges: Array<string | undefined> = [];

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), 'oam-download-'));
    ranges.length = 0;
    server = createServer((req, res) => {
      ranges.push(req.headers.range);
      answer(req, res);
    });
    await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready));
    const { port } = server.address() as AddressInfo;
    url = `http://127.0.0.1:${port}/mali.osm.pbf`;
  });
  afterEach(async () => {
    server.closeAllConnections();
    await new Promise((closed) => server.close(closed));
    rmSync(dir, { recursive: true, force: true });
  });

  /** Waits for the bytes to be on the disk: a busy computer takes its time. */
  async function whenReceived(size: number) {
    const received = () =>
      statSync(`${target()}.part`, { throwIfNoEntry: false })?.size;
    while (received() !== size) await wait(5);
  }

  /** A server that knows `Range`, and cuts its first answers short. */
  function serve(file: Buffer, etag: string, cuts: number) {
    answer = (req, res) => {
      const same = req.headers['if-range'] === etag;
      const from = same
        ? Number(/bytes=(\d+)-/.exec(req.headers.range ?? '')?.[1] ?? 0)
        : 0;
      const rest = file.subarray(from);
      res.writeHead(from > 0 ? 206 : 200, {
        ETag: etag,
        'Last-Modified': MODIFIED,
        'Content-Length': rest.length,
      });
      if (cuts-- > 0) {
        res.write(rest.subarray(0, 3000));
        void whenReceived(from + 3000).then(() => res.destroy());
      } else res.end(rest);
    };
  }
  const target = () => join(dir, 'mali.osm.pbf');
  const download = () => downloadFile(url, target(), undefined, 1);

  it('asks only for the missing bytes, and gives back the whole file', async () => {
    serve(FILE, '"a"', 2);
    await expect(download()).resolves.toBe(MODIFIED);
    expect(readFileSync(target()).equals(FILE)).toBe(true);
    expect(ranges).toEqual([undefined, 'bytes=3000-', 'bytes=6000-']);
    expect(readdirSync(dir)).toEqual(['mali.osm.pbf']);
  });

  it('goes on at the next call when every attempt was cut', async () => {
    serve(Buffer.concat([FILE, FILE]), '"a"', 4);
    await expect(download()).rejects.toThrow();
    expect(readdirSync(dir)).not.toContain('mali.osm.pbf');
    await download();
    expect(ranges.at(-1)).toBe('bytes=12000-');
    expect(readFileSync(target())).toHaveLength(20_000);
  });

  it('starts again when the server has a newer file', async () => {
    serve(Buffer.concat([FILE, FILE]), '"a"', 4);
    await expect(download()).rejects.toThrow();
    const newer = Buffer.from('new'.repeat(2000));
    serve(newer, '"b"', 0);
    await download();
    expect(readFileSync(target()).equals(newer)).toBe(true);
  });

  it('does not insist when the file does not exist', async () => {
    answer = (_req, res) => void res.writeHead(404).end();
    await expect(download()).rejects.toThrow('HTTP 404');
    expect(ranges).toHaveLength(1);
  });
});
