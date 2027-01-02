import { access, readFile, rename, rm, writeFile } from 'fs/promises';
import { promisify } from 'util';
import { gunzip, type ZlibOptions } from 'zlib';
import { downloadFile } from '../../sync/pbf/resumable-download';
import { dataPath, ensureDataArea } from '../../tools/data-dir';
import {
  type Boundaries,
  formatBoundaries,
  mergeBoundaries,
  parseBoundaries,
} from './boundary-file';

type Log = (message: string) => void;

/**
 * The files with the administrative areas, one by country.
 *
 *   data/boundaries/ml.geojson      the one of the operator, when there is one
 *   data/boundaries/ml.geojson.gz   ours, downloaded
 *
 * Ours are made by `scripts/build-boundaries.mjs`.
 */
const ownFile = (code: string) =>
  dataPath('boundaries', `${code.toLowerCase()}.geojson`);

function baseUrl(): string {
  return (
    process.env.OAM_BOUNDARIES_BASE_URL?.trim() ||
    'https://github.com/openafricamaps/openafricamaps/releases/download/boundaries'
  ).replace(/\/+$/, '');
}

/** The boundaries to import: those of the operator, otherwise ours. */
export async function loadBoundaries(
  code: string,
  log: Log = () => undefined,
): Promise<Boundaries> {
  const own = ownFile(code);
  const path = (await exists(own)) ? own : await ourFile(code, log);
  log(`Reading ${path}…`);
  try {
    const boundaries = mergeBoundaries([parseBoundaries(await read(path))]);
    checkCountry(boundaries, code);
    return boundaries;
  } catch (cause) {
    throw new Error(`${path}: ${(cause as Error).message}.`, { cause });
  }
}

/**
 * Keeps the files of the operator for the next imports. Without a level, the
 * areas of the first file are of level 1, those of the second of level 2…
 */
export async function keepOwnBoundaries(
  code: string,
  paths: string[],
): Promise<Boundaries> {
  const parts: Boundaries[] = [];
  for (const [i, path] of paths.entries()) {
    try {
      parts.push(parseBoundaries(await read(path), i + 1));
      checkCountry(parts[i], code);
    } catch (cause) {
      throw new Error(`${path}: ${(cause as Error).message}.`, { cause });
    }
  }
  const boundaries = mergeBoundaries(parts);
  boundaries.about.country = code.toUpperCase();
  await ensureDataArea('boundaries');
  const own = ownFile(code);
  await writeFile(`${own}.part`, formatBoundaries(boundaries));
  await rename(`${own}.part`, own);
  return boundaries;
}

/** Goes back to our file at the next import. */
export async function forgetOwnBoundaries(code: string): Promise<void> {
  await rm(ownFile(code), { force: true });
}

async function ourFile(code: string, log: Log): Promise<string> {
  const path = `${ownFile(code)}.gz`;
  const url = `${baseUrl()}/${code.toLowerCase()}.geojson.gz`;
  await ensureDataArea('boundaries');
  try {
    log(`Downloading ${url}…`);
    await downloadFile(url, path, log);
  } catch (cause) {
    const reason = (cause as Error).message;
    if (!(await exists(path))) {
      throw new Error(
        `The boundaries of ${code} were not received (${reason}) Retry later, or give your own file: oam boundaries ${code.toLowerCase()} <file>`,
        { cause },
      );
    }
    log(`Using the file already downloaded: ${reason}`);
  }
  return path;
}

/** The largest file has 100 MB; a string cannot have much more than this. */
const MAX_BYTES = 500 * 1024 ** 2;

async function read(path: string): Promise<string> {
  const content = await readFile(path);
  const compressed = content[0] === 0x1f && content[1] === 0x8b;
  const text = compressed
    ? await promisify<Buffer, ZlibOptions, Buffer>(gunzip)(content, {
        maxOutputLength: MAX_BYTES,
      })
    : content;
  return text.toString();
}

function checkCountry({ about }: Boundaries, code: string): void {
  if (about.country && about.country !== code.toUpperCase()) {
    throw new Error(`this is the file of ${about.country}, not of ${code}`);
  }
}

const exists = (path: string) =>
  access(path).then(
    () => true,
    () => false,
  );
