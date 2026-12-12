import type { SessionTokens } from '@almafarms/shared';
import { type NextRequest, NextResponse } from 'next/server';
import { callApi } from './lib/call-api';
import { ACCESS_COOKIE, REFRESH_COOKIE, sessionCookies } from './lib/session';

/**
 * Keeps staff signed in by swapping an expired access token for a new one before the page runs.
 * This is not the access check: the API checks every request itself.
 */
export async function proxy(request: NextRequest): Promise<NextResponse> {
  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
  if (request.cookies.has(ACCESS_COOKIE) || !refreshToken) return NextResponse.next();

  const reply = await callApi('auth/refresh', request.headers, {
    method: 'POST',
    body: { refreshToken },
  }).catch(() => null);

  if (reply?.ok) {
    const cookies = sessionCookies((await reply.json()) as SessionTokens);
    // For this request...
    for (const { name, value } of cookies) request.cookies.set(name, value);
    const response = NextResponse.next({ request: { headers: request.headers } });
    // ...and for the browser.
    for (const cookie of cookies) response.cookies.set(cookie);
    return response;
  }
  const response = NextResponse.next();
  // Keep the token when the API is only unreachable, so a restart does not sign everyone out.
  if (reply?.status === 401) response.cookies.delete(REFRESH_COOKIE);
  return response;
}

export const config = {
  matcher: ['/((?!_next/|healthz|login|invite|favicon.ico).*)'],
};
