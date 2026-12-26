import { open } from '@op-engineering/op-sqlite';
import { Platform } from 'react-native';
import {
  config,
  fs,
  type FetchBlobResponse,
  type StatefulPromise,
} from 'react-native-blob-util';
import {
  OfflineDownloadError,
  type OfflineDatabase,
  type OfflineDriver,
} from './driver';

/** A connection that gives nothing for this long is considered cut. */
const SILENCE_MS = 30_000;

/** Files with `react-native-blob-util`, search with `op-sqlite`. */
export function nativeDriver(directory?: string): OfflineDriver {
  return {
    directory: directory ?? fs.dirs.DocumentDir,
    exists: (path) => fs.exists(path),
    list: async (path) => ((await fs.isDir(path)) ? fs.ls(path) : []),
    async makeDirectory(path) {
      if (await fs.isDir(path)) return;
      await fs.mkdir(path);
      // Apple refuses apps that save what can be downloaded again.
      if (Platform.OS === 'ios') await fs.excludeFromBackup(path);
    },
    readText: (path) => fs.readFile(path, 'utf8'),
    async writeText(path, text) {
      await fs.writeFile(path, text, 'utf8');
    },
    move: (from, to) => fs.mv(from, to),
    remove: (path) => fs.unlink(path),
    sha256: async (path) => (await fs.hash(path, 'sha256')).toLowerCase(),

    async download(url, path, { headers, onBytes, signal }) {
      const task = config({ path, resumable: true, timeout: SILENCE_MS }).fetch(
        'GET',
        url,
        headers,
      );
      // `pause` keeps what was received, `cancel` would delete it.
      await settled(task, () => task.pause(), { onBytes, signal });
    },

    async fetchFile(url, path, headers) {
      const task = config({ path, timeout: SILENCE_MS }).fetch(
        'GET',
        url,
        headers,
      );
      const { status } = await settled(task, () => task.cancel());
      if (status < 200 || status >= 300) await fs.unlink(path);
      return status;
    },

    openDatabase: (folder, name) => openReadOnly(folder, name),
  };
}

/** Waits for a request, and gives it up on silence or when asked. */
function settled(
  task: StatefulPromise<FetchBlobResponse>,
  giveUp: () => Promise<void>,
  {
    onBytes,
    signal,
  }: { onBytes?: (bytes: number) => void; signal?: AbortSignal } = {},
): Promise<FetchBlobResponse> {
  return new Promise((resolve, reject) => {
    let timer: ReturnType<typeof setTimeout>;
    const end = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
    };
    const stop = (message: string) => {
      end();
      const failure = new OfflineDownloadError(message);
      giveUp().then(
        () => reject(failure),
        () => reject(failure),
      );
    };
    const onAbort = () => stop('Stopped.');
    const wait = () => {
      clearTimeout(timer);
      timer = setTimeout(
        () => stop(`Nothing received for ${SILENCE_MS / 1000} s.`),
        SILENCE_MS,
      );
    };
    wait();
    signal?.addEventListener('abort', onAbort);
    void task.progress({ interval: 250 }, (received) => {
      wait();
      onBytes?.(received);
    });
    task.then(
      (response) => {
        end();
        resolve(response);
      },
      (error: unknown) => {
        end();
        reject(explain(error));
      },
    );
    if (signal?.aborted) onAbort();
  });
}

function explain(error: unknown): OfflineDownloadError {
  const { message, respInfo } = error as {
    message?: string;
    respInfo?: { status?: number };
  };
  const status = Number(respInfo?.status) || undefined;
  return new OfflineDownloadError(
    status && status >= 400
      ? `HTTP ${status}.`
      : `The download was cut: ${message ?? 'unknown reason'}`,
    status,
    error,
  );
}

function openReadOnly(folder: string, name: string): OfflineDatabase {
  const database = open({ name, location: folder, readOnly: true });
  return {
    async all(sql, parameters) {
      try {
        return (await database.execute(sql, parameters)).rows;
      } catch (error) {
        if (!/no such module/i.test(String(error))) throw error;
        throw new Error(
          'The search needs "op-sqlite": { "fts5": true, "rtree": true } in the package.json of the app, then a new build.',
          { cause: error },
        );
      }
    },
    close: () => database.close(),
  };
}
