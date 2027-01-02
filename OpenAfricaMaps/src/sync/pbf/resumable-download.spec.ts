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
  function serve(file: Buffer, modified: string, cuts: number) {
    answer = (req, res) => {
      const from = Number(
        /bytes=(\d+)-/.exec(req.headers.range ?? '')?.[1] ?? 0,
      );
      const rest = file.subarray(from);
      res.writeHead(from > 0 ? 206 : 200, {
        'Last-Modified': modified,
        'Content-Length': rest.length,
        ...(from > 0 && {
          'Content-Range': `bytes ${from}-${file.length - 1}/${file.length}`,
        }),
      });
      if (cuts-- > 0) {
        res.write(rest.subarray(0, 3000));
        void whenReceived(from + 3000).then(() => res.destroy());
      } else res.end(rest);
    };
  }
  /** The first answer is cut short, then the server is down. */
  function serveThenFail(file: Buffer) {
    serve(file, MODIFIED, 1);
    const first = answer;
    answer = (req, res) => {
      first(req, res);
      answer = (_req, down) => void down.writeHead(503).end();
    };
  }
  const target = () => join(dir, 'mali.osm.pbf');
  const download = () => downloadFile(url, target(), undefined, 1);

  it('asks only for the missing bytes, and gives back the whole file', async () => {
    serve(FILE, MODIFIED, 2);
    await expect(download()).resolves.toBe(MODIFIED);
    expect(readFileSync(target()).equals(FILE)).toBe(true);
    expect(ranges).toEqual([undefined, 'bytes=3000-', 'bytes=6000-']);
    expect(readdirSync(dir)).toEqual(['mali.osm.pbf']);
  });

  it('does not give up while each attempt brings something', async () => {
    const large = Buffer.concat([FILE, FILE, FILE]);
    serve(large, MODIFIED, 9);
    await download();
    expect(ranges).toHaveLength(10);
    expect(readFileSync(target()).equals(large)).toBe(true);
  });

  it('gives up when nothing comes any more, and goes on at the next call', async () => {
    serveThenFail(FILE);
    await expect(download()).rejects.toThrow('HTTP 503');
    expect(ranges).toHaveLength(6);
    expect(readdirSync(dir)).not.toContain('mali.osm.pbf');
    // Another server of the mirror, which dates the same file minutes later.
    serve(FILE, 'Wed, 30 Dec 2026 23:55:29 GMT', 0);
    await download();
    expect(ranges.at(-1)).toBe('bytes=3000-');
    expect(readFileSync(target()).equals(FILE)).toBe(true);
  });

  it('starts again when the server has a newer file', async () => {
    serveThenFail(FILE);
    await expect(download()).rejects.toThrow();
    // The same size on purpose: only the date tells them apart.
    const newer = Buffer.from('9876543210'.repeat(1000));
    serve(newer, 'Thu, 31 Dec 2026 23:53:26 GMT', 0);
    await download();
    expect(readFileSync(target()).equals(newer)).toBe(true);
  });

  it('does not insist when the file does not exist', async () => {
    answer = (_req, res) => void res.writeHead(404).end();
    await expect(download()).rejects.toThrow('HTTP 404');
    expect(ranges).toHaveLength(1);
  });
});
