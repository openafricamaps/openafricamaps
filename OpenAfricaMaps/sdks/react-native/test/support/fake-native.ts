/**
 * The native side of `react-native-blob-util` and `op-sqlite`, on Node.js. The
 * JavaScript of the first one is the real one, resume included.
 */
import { createHash } from 'node:crypto';
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { get, type ClientRequest, type IncomingMessage } from 'node:http';
import { DeviceEventEmitter } from 'react-native';

interface Options {
  path: string;
  range?: { from: number; ifRange?: string };
}

type Outcome = (
  error: { code: string; message: string } | null,
  type?: string,
  data?: string,
  info?: object,
) => void;

const requests = new Map<string, ClientRequest>();

const failure = (code: string, message: string) =>
  Object.assign(new Error(message), { code });

/** Where a native function would fail. */
function mustExist(path: string) {
  if (!existsSync(path)) throw failure('ENOENT', `No file at ${path}`);
}

const isFolder = (path: string) =>
  existsSync(path) && statSync(path).isDirectory();

/** Native functions answer later, and reject instead of throwing. */
const later =
  <A extends unknown[], T>(run: (...args: A) => T) =>
  (...args: A): Promise<T> =>
    new Promise((resolve) => resolve(run(...args)));

export function fakeFiles(documents: string) {
  return {
    getConstants: () => ({ DocumentDir: documents }),
    addListener: () => undefined,
    removeListeners: () => undefined,
    exists: later((path: string) => ({
      exists: existsSync(path),
      isDirectory: isFolder(path),
    })),
    ls: later((path: string) => readdirSync(path)),
    stat: later((path: string) => {
      mustExist(path);
      const { size, mtimeMs } = statSync(path);
      return { path, filename: '', type: 'file', size, lastModified: mtimeMs };
    }),
    mkdir: later((path: string) => {
      if (existsSync(path)) throw failure('EEXIST', `${path} already exists`);
      mkdirSync(path, { recursive: true });
      return true;
    }),
    mv: later((from: string, to: string) => {
      mustExist(from);
      if (isFolder(to)) throw failure('EEXIST', `${to} is a directory`);
      renameSync(from, to);
    }),
    unlink: later((path: string) =>
      rmSync(path, { recursive: true, force: true }),
    ),
    readFile: later((path: string) => {
      mustExist(path);
      return readFileSync(path, 'utf8');
    }),
    writeFile: later((path: string, _encoding: string, data: string) => {
      writeFileSync(path, data);
      return data.length;
    }),
    hash: later((path: string) =>
      createHash('sha256').update(readFileSync(path)).digest('hex'),
    ),
    excludeFromBackupKey: later(() => []),
    enableProgressReport: () => undefined,
    cancelRequest: later((id: string) => {
      requests.get(id)?.destroy();
    }),
    fetchBlob(
      { path, range }: Options,
      taskId: string,
      _method: string,
      url: string,
      headers: Record<string, string>,
      _body: unknown,
      done: Outcome,
    ) {
      const asked = {
        ...headers,
        ...(range ? { range: `bytes=${range.from}-` } : {}),
        ...(range?.ifRange ? { 'if-range': range.ifRange } : {}),
      };
      let ended = false;
      const end: Outcome = (...outcome) => {
        if (ended) return;
        ended = true;
        requests.delete(taskId);
        done(...outcome);
      };
      const cut = (error: Error) =>
        end({ code: 'ECONNRESET', message: error.message });
      const request = get(url, { headers: asked }, (response) => {
        const { statusCode: status = 0 } = response;
        const info = { taskId, status, headers: response.headers };
        DeviceEventEmitter.emit('ReactNativeBlobUtilState', info);
        const from = keptBytes(response, range?.from);
        // Another answer to a range leaves the file as it was.
        const writes = !range || status === 200 || from > 0;
        if (writes && from === 0) writeFileSync(path, '');
        let written = from;
        response.on('data', (chunk: Buffer) => {
          if (!writes) return;
          appendFileSync(path, chunk);
          written += chunk.length;
          DeviceEventEmitter.emit('ReactNativeBlobUtilProgress', {
            taskId,
            written: String(written),
            total: '-1',
          });
        });
        response.on('end', () => end(null, 'path', path, info));
        response.on('error', cut);
      });
      request.on('error', cut);
      requests.set(taskId, request);
    },
  };
}

/** Bytes on the device that the answer continues. */
function keptBytes(response: IncomingMessage, asked = 0): number {
  const start = /^bytes (\d+)-/.exec(response.headers['content-range'] ?? '');
  return response.statusCode === 206 && Number(start?.[1]) === asked
    ? asked
    : 0;
}

/** Jest 29 does not know `node:sqlite`. */
export const { DatabaseSync } = process.getBuiltinModule('node:sqlite');

export const fakeSqlite = {
  open({ name, location }: { name: string; location: string }) {
    const path = `${location}/${name}`;
    const database = new DatabaseSync(path, { readOnly: true });
    return {
      execute: later(
        (sql: string, parameters: (string | number | null)[] = []) => ({
          rows: database.prepare(sql).all(...parameters),
        }),
      ),
      close() {
        database.close();
      },
    };
  },
};
