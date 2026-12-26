/** The only paths of the service this site relays. */
const RELAYED = /^\/(v1\/admin\/|metrics$|health(\/|$))/;
const SENT = ['authorization', 'content-type', 'accept'];
const RETURNED = ['content-type', 'retry-after'];

/**
 * The administration of the service refuses requests sent by the pages of
 * another site. They go through this server instead, which accepts them from
 * its own pages only. The administration code is still checked by the service.
 */
async function relay(request: Request): Promise<Response> {
  const { pathname, search } = new URL(request.url);
  const path = pathname.replace(/^\/oam-server/, '');
  const origin = request.headers.get('origin');
  const ownPage = !origin || URL.parse(origin)?.host === request.headers.get('host');
  if (!RELAYED.test(path) || !ownPage) return new Response(null, { status: 403 });

  const service = (process.env.OAM_URL ?? 'http://localhost:3005').replace(/\/+$/, '');
  const withBody = request.method !== 'GET' && request.method !== 'HEAD';
  try {
    const answer = await fetch(`${service}${path}${search}`, {
      method: request.method,
      headers: pick(request.headers, SENT),
      body: withBody ? await request.arrayBuffer() : undefined,
      cache: 'no-store',
      redirect: 'manual',
    });
    return new Response(answer.body, { status: answer.status, headers: pick(answer.headers, RETURNED) });
  } catch {
    return new Response(null, { status: 502 });
  }
}

function pick(headers: Headers, names: string[]): Headers {
  const kept = new Headers();
  for (const name of names) {
    const value = headers.get(name);
    if (value) kept.set(name, value);
  }
  return kept;
}

export { relay as DELETE, relay as GET, relay as PATCH, relay as POST, relay as PUT };
