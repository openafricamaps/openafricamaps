import { createReadStream } from 'fs';
import { pipeline } from 'node:stream';
import type { Response } from 'express';
import type { PublicRequest } from '../guards/public-request.types';
import { keepAnswer } from './cache-policy';

export interface RangedFile {
  path: string;
  size: number;
  /** Strong validator, quotes included. */
  etag: string;
  contentType: string;
  /** Name suggested to the client that saves the file. */
  downloadName: string;
  /** How long the client may keep the file without asking again. */
  keptSeconds: number;
}

/**
 * Serves a file with `ETag` revalidation (304) and resumable downloads
 * (`Range` → 206 or 416). A client resuming with `If-Range` gets the whole
 * file when it changed meanwhile, never a mix of two versions.
 */
export function sendRangedFile(
  req: PublicRequest,
  res: Response,
  file: RangedFile,
): void {
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('ETag', file.etag);
  keepAnswer(req, res, file.keptSeconds);
  if (matchesEtag(req.headers['if-none-match'], file.etag)) {
    res.status(304).end();
    return;
  }

  const ifRange = req.headers['if-range'];
  const rangeHeader =
    ifRange === undefined || ifRange === file.etag
      ? req.headers.range
      : undefined;
  let range: ByteRange | null = null;
  if (rangeHeader !== undefined) {
    range = parseByteRange(rangeHeader, file.size);
    if (!range) {
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Range', `bytes */${file.size}`);
      res.status(416).end();
      return;
    }
    res.status(206);
    res.setHeader(
      'Content-Range',
      `bytes ${range.start}-${range.end}/${file.size}`,
    );
  }

  res.setHeader('Content-Type', file.contentType);
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${file.downloadName}"`,
  );
  res.setHeader(
    'Content-Length',
    String(range ? range.end - range.start + 1 : file.size),
  );
  sendBytes(res, file.path, range);
}

/** Sends a file, or a part of it, once the headers are set. */
export function sendBytes(
  res: Response,
  path: string,
  range: ByteRange | null,
): void {
  // The client may already be gone: `pipeline` would throw, the file left open.
  if (res.destroyed) return;
  // `pipeline` closes the file when the client hangs up, and cuts the response
  // when the file cannot be read; there is nothing left to report by then.
  pipeline(createReadStream(path, range ?? {}), res, () => undefined);
}

export function matchesEtag(header: string | undefined, etag: string): boolean {
  if (!header) return false;
  return header
    .split(',')
    .map((part) => part.trim().replace(/^W\//, ''))
    .some((part) => part === '*' || part === etag);
}

export interface ByteRange {
  start: number;
  end: number;
}

/** A single `bytes=` range within the file, or null when not satisfiable. */
export function parseByteRange(
  header: string,
  totalSize: number,
): ByteRange | null {
  const m = header.trim().match(/^bytes=(\d*)-(\d*)$/i);
  if (!m) return null;
  const [, rawStart, rawEnd] = m;
  if (!rawStart && !rawEnd) return null;

  let start: number;
  let end: number;
  if (!rawStart) {
    const suffix = Number(rawEnd);
    if (!Number.isInteger(suffix) || suffix <= 0) return null;
    start = Math.max(0, totalSize - suffix);
    end = totalSize - 1;
  } else {
    start = Number(rawStart);
    end = rawEnd ? Math.min(Number(rawEnd), totalSize - 1) : totalSize - 1;
  }

  if (
    !Number.isInteger(start) ||
    !Number.isInteger(end) ||
    start < 0 ||
    start > end ||
    start >= totalSize
  ) {
    return null;
  }
  return { start, end };
}
