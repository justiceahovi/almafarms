// Used by both proxy.ts and the pages, so it must not import anything page-only.
const BASE = process.env.API_INTERNAL_URL ?? 'http://localhost:4000';

export function callApi(
  path: string,
  from: Headers,
  options: {
    method?: string;
    /** Sent as JSON. */
    body?: unknown;
    /** Sent as it is, instead of `body`. */
    file?: Blob | undefined;
    token?: string | undefined;
  } = {},
): Promise<Response> {
  const headers = new Headers({
    'Content-Type': options.file ? 'application/octet-stream' : 'application/json',
  });
  if (options.token) headers.set('Authorization', `Bearer ${options.token}`);
  // Without these the audit log would show this server instead of the person. Only the last
  // address was added by our own Caddy. Anything before it could be made up by the browser.
  const address = from.get('x-forwarded-for')?.split(',').at(-1)?.trim();
  if (address) headers.set('X-Forwarded-For', address);
  const userAgent = from.get('user-agent');
  if (userAgent) headers.set('User-Agent', userAgent);

  return fetch(`${BASE}/v1/${path}`, {
    method: options.method ?? 'GET',
    headers,
    cache: 'no-store',
    signal: AbortSignal.timeout(options.file ? 60_000 : 15_000),
    ...(options.body !== undefined && { body: JSON.stringify(options.body) }),
    ...(options.file && { body: options.file }),
  });
}
