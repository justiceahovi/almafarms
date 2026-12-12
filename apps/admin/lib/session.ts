import type { SessionTokens } from '@almafarms/shared';

export const ACCESS_COOKIE = 'almafarms_access';
export const REFRESH_COOKIE = 'almafarms_refresh';

/**
 * Tokens live in cookies that scripts in the page cannot read. The access cookie disappears a
 * little before its token expires, which tells proxy.ts to fetch a new one.
 */
export function sessionCookies(tokens: SessionTokens) {
  const shared = {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
  } as const;
  return [
    {
      ...shared,
      name: ACCESS_COOKIE,
      value: tokens.accessToken,
      maxAge: tokens.accessExpiresInSeconds - 30,
    },
    {
      ...shared,
      name: REFRESH_COOKIE,
      value: tokens.refreshToken,
      expires: new Date(tokens.refreshExpiresAt),
    },
  ];
}
