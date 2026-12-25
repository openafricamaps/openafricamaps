/**
 * Whether an OSRM engine answers. It runs outside Node: a `nearest` query
 * proves it, wherever the installed countries are.
 */
export async function engineAnswers(
  url: string,
  timeoutMs = 3000,
): Promise<boolean> {
  try {
    const res = await fetch(
      `${url.replace(/\/+$/, '')}/nearest/v1/driving/0,0`,
      { signal: AbortSignal.timeout(timeoutMs) },
    );
    if (!res.ok) return false;
    const body = (await res.json()) as { code?: string };
    return body.code === 'Ok';
  } catch {
    return false;
  }
}
