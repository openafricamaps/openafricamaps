/** What offline maps need from the device. The tests run on Node.js files. */
export interface OfflineDriver {
  /** Where the app keeps its files; never a cache folder. */
  readonly directory: string;
  exists(path: string): Promise<boolean>;
  /** Names of the entries of a folder; empty when it does not exist. */
  list(path: string): Promise<string[]>;
  /** With its parents; an existing folder is fine. */
  makeDirectory(path: string): Promise<void>;
  readText(path: string): Promise<string>;
  writeText(path: string, text: string): Promise<void>;
  /** Replaces a file; the destination of a folder must not exist. */
  move(from: string, to: string): Promise<void>;
  /** A file or a folder with its content; a missing one is fine. */
  remove(path: string): Promise<void>;
  sha256(path: string): Promise<string>;
  /**
   * Writes a large file at `path` once complete. After a cut, the same call
   * goes on from what was received, also in a later run of the app.
   */
  download(url: string, path: string, request: DownloadRequest): Promise<void>;
  /** Writes a small file and returns the HTTP status; nothing on an error. */
  fetchFile(
    url: string,
    path: string,
    headers: Record<string, string>,
  ): Promise<number>;
  /** Opens a SQLite file read-only. */
  openDatabase(folder: string, name: string): OfflineDatabase;
}

export interface DownloadRequest {
  headers: Record<string, string>;
  /** Bytes on the device so far, those of earlier attempts included. */
  onBytes: (bytes: number) => void;
  signal?: AbortSignal;
}

export type SqlValue = string | number | null;

export interface OfflineDatabase {
  /** `?1`, `?2`… are the parameters, in order. */
  all(sql: string, parameters?: SqlValue[]): Promise<Record<string, unknown>[]>;
  close(): void;
}

/**
 * A download that did not finish. What was received is kept: calling
 * `download()` again goes on from there.
 */
export class OfflineDownloadError extends Error {
  constructor(
    message: string,
    /** HTTP status, when the server answered. */
    readonly status?: number,
    override readonly cause?: unknown,
  ) {
    super(message);
    this.name = 'OfflineDownloadError';
  }
}
