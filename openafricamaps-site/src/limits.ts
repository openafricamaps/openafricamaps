/** Address of the visitor: the last one written, by the proxy closest to this server. */
export function visitor(request: Request): string {
  return request.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim().slice(0, 64) || 'unknown';
}

/** Counts the requests of each visitor. The function returned says whether one more is allowed. */
export function perMinute(limit: number): (who: string) => boolean {
  let minute = 0;
  const received = new Map<string, number>();
  return (who) => {
    const now = Math.floor(Date.now() / 60_000);
    if (now !== minute) {
      minute = now;
      received.clear();
    }
    const count = (received.get(who) ?? 0) + 1;
    received.set(who, count);
    return count <= limit;
  };
}

/** The body of a request, or `null` as soon as it is heavier than `heaviest` bytes. */
export async function readBody(request: Request, heaviest: number): Promise<ArrayBuffer | null> {
  if (Number(request.headers.get('content-length')) > heaviest) return null;
  if (!request.body) return new ArrayBuffer(0);
  const parts: Uint8Array<ArrayBuffer>[] = [];
  let weight = 0;
  // The announced length may be missing: count what really comes in.
  const reader = request.body.getReader();
  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    weight += part.value.byteLength;
    if (weight > heaviest) {
      await reader.cancel();
      return null;
    }
    parts.push(part.value);
  }
  return new Blob(parts).arrayBuffer();
}
