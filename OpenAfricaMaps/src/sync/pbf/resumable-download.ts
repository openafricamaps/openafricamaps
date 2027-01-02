import { createWriteStream } from 'fs';
import { readFile, rename, rm, stat, statfs, writeFile } from 'fs/promises';
import { dirname } from 'path';
import { Readable } from 'stream';
import { pipeline } from 'stream/promises';
import { setTimeout as wait } from 'timers/promises';
import { fetchCheckingRedirects } from '../../common/utils/safe-fetch.util';
import { isSamePublication } from './publication-date';

/** In a row without receiving anything: about two minutes. */
const ATTEMPTS = 6;
const FIRST_WAIT_MS = 2_000;
/** Left free on the disk: the tools need some room after the download. */
const SPARE_BYTES = 1024 ** 3;

type Log = (message: string) => void;

/** What the server said of the file, next to the part already received. */
interface PartMeta {
  url: string;
  /**
   * Size of the whole file and its date: they tell whether the rest belongs to
   * the same file. `If-Range` cannot: each server of a mirror has its own ETag.
   */
  size: number;
  lastModified: string;
}

/** Another attempt would give the same answer. */
class FinalError extends Error {}

/**
 * Downloads a file to `path` and returns its `Last-Modified`.
 *
 * It is written to `<path>.part`, then renamed: a truncated file is never
 * taken for the whole one. After a cut, now or at the next call, only the
 * missing bytes are asked for, unless the server has a newer file.
 */
export async function downloadFile(
  url: string,
  path: string,
  log: Log = () => undefined,
  firstWaitMs = FIRST_WAIT_MS,
): Promise<string | null> {
  for (let attempt = 1; ; attempt++) {
    const before = await receivedBytes(path);
    try {
      return await downloadRest(url, path, log);
    } catch (error) {
      if (error instanceof FinalError) throw error;
      // A large file on a poor connection is cut many times, and still arrives.
      if ((await receivedBytes(path)) > before) attempt = 1;
      if (attempt === ATTEMPTS) throw error;
      log(`Download interrupted (${String(error)}): trying again.`);
      await wait(firstWaitMs * 2 ** (attempt - 1));
    }
  }
}

async function downloadRest(
  url: string,
  path: string,
  log: Log,
): Promise<string | null> {
  const part = `${path}.part`;
  const known = await receivedPart(url, part);
  const response = await fetchCheckingRedirects(url, {
    headers: known ? { Range: `bytes=${known.received}-` } : {},
  });
  if (response.status === 416) {
    await forget(part);
    throw new Error('the part already received is not usable');
  }
  if (!response.ok || !response.body) {
    const message = `Download of ${url} failed: HTTP ${response.status}.`;
    throw response.status < 500 ? new FinalError(message) : new Error(message);
  }

  if (response.status === 206 && !(known && isSameFile(response, known))) {
    await response.body.cancel();
    await forget(part);
    throw new Error('the server has another file');
  }

  const start = response.status === 206 && known ? known.received : 0;
  const length = Number(response.headers.get('content-length')) || null;
  if (start > 0) {
    log(`Going on from ${megabytes(start)} MB already received.`);
  } else {
    await writePartMeta(url, part, response);
  }
  await checkFreeSpace(path, length);

  await pipeline(
    Readable.fromWeb(response.body as Parameters<typeof Readable.fromWeb>[0]),
    createWriteStream(part, { flags: start > 0 ? 'a' : 'w' }),
  );
  if (length !== null && (await stat(part)).size !== start + length) {
    throw new Error('the file is not complete');
  }
  await rename(part, path);
  await forget(part);
  return response.headers.get('last-modified');
}

async function receivedBytes(path: string): Promise<number> {
  return (await stat(`${path}.part`).catch(() => null))?.size ?? 0;
}

const metaOf = (part: string) => `${part}.json`;

async function receivedPart(
  url: string,
  part: string,
): Promise<(PartMeta & { received: number }) | null> {
  try {
    const meta = JSON.parse(await readFile(metaOf(part), 'utf8')) as PartMeta;
    const { size: received } = await stat(part);
    return meta.url === url && meta.size > received && received > 0
      ? { ...meta, received }
      : null;
  } catch {
    return null;
  }
}

function isSameFile({ headers }: Response, known: PartMeta): boolean {
  const total = /\/(\d+)$/.exec(headers.get('content-range') ?? '')?.[1];
  return (
    Number(total) === known.size &&
    isSamePublication(
      new Date(headers.get('last-modified') ?? NaN),
      new Date(known.lastModified),
    )
  );
}

async function writePartMeta(
  url: string,
  part: string,
  { headers }: Response,
): Promise<void> {
  await forget(part);
  const size = Number(headers.get('content-length'));
  const lastModified = headers.get('last-modified');
  if (!size || !lastModified) return;
  const meta: PartMeta = { url, size, lastModified };
  await writeFile(metaOf(part), JSON.stringify(meta));
}

async function forget(part: string): Promise<void> {
  await rm(part, { force: true });
  await rm(metaOf(part), { force: true });
}

async function checkFreeSpace(
  path: string,
  length: number | null,
): Promise<void> {
  const { bavail, bsize } = await statfs(dirname(path));
  const free = bavail * bsize;
  const needed = (length ?? 0) + SPARE_BYTES;
  if (free < needed) {
    throw new FinalError(
      `Not enough disk space: ${megabytes(free)} MB free, ${megabytes(needed)} MB needed.`,
    );
  }
}

const megabytes = (bytes: number) => (bytes / 1e6).toFixed(0);
