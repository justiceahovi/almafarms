import type { SessionTokens } from '@almafarms/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SessionManager } from './session-manager';
import type { Storage } from './storage';

const tokens = (n: number): SessionTokens => ({
  accessToken: `access-${n}`,
  accessExpiresInSeconds: 900,
  refreshToken: `refresh-${n}`,
  refreshExpiresAt: '2027-01-01T00:00:00.000Z',
  account: { id: 'u1', role: 'investor', name: null, email: 'a@b.com', phone: '+233245550142' },
});

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const expired = () => json({ code: 'session_expired', message: 'Sign in again' }, 401);

let values: Map<string, string>;
let storage: Storage;
const fetcher = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const calls = () => fetcher.mock.calls.map(([url]) => url.split('/v1/')[1]);

beforeEach(() => {
  fetcher.mockReset();
  values = new Map();
  storage = {
    get: (key) => Promise.resolve(values.get(key) ?? null),
    set: (key, value) => Promise.resolve(void values.set(key, value)),
    remove: (key) => Promise.resolve(void values.delete(key)),
  };
});

/** The app as it is after a restart: signed in, but with no access token in memory. */
async function restarted(): Promise<SessionManager> {
  await new SessionManager('http://api', storage, fetcher).start(tokens(1));
  const manager = new SessionManager('http://api', storage, fetcher);
  await manager.load();
  return manager;
}

describe('SessionManager', () => {
  it('starts locked when someone is signed in, and signed out otherwise', async () => {
    const fresh = new SessionManager('http://api', storage, fetcher);
    await fresh.load();
    expect(fresh.getState().status).toBe('signedOut');
    expect((await restarted()).getState().status).toBe('locked');
  });

  it('never saves the access token', async () => {
    await restarted();
    expect([...values.values()].join()).not.toContain('access-1');
  });

  it('renews once for requests made at the same time, and saves the new token', async () => {
    const manager = await restarted();
    fetcher.mockResolvedValueOnce(json(tokens(2)));
    fetcher.mockImplementation(() => Promise.resolve(json({ ok: true })));
    await Promise.all([manager.request('me'), manager.request('me'), manager.request('me')]);
    expect(calls()).toEqual(['auth/refresh', 'me', 'me', 'me']);
    expect(values.get('session')).toContain('refresh-2');
  });

  it('signs out when the server ended the session', async () => {
    const manager = await restarted();
    fetcher.mockImplementation(() => Promise.resolve(expired()));
    await expect(manager.request('me')).rejects.toThrow('Sign in again');
    expect(manager.getState().status).toBe('signedOut');
    expect(values.size).toBe(0);
  });

  it('stays signed in when there is no connection', async () => {
    const manager = await restarted();
    fetcher.mockRejectedValue(new TypeError('Network request failed'));
    await expect(manager.request('me')).rejects.toMatchObject({ code: 'offline' });
    expect(manager.getState().status).toBe('locked');
    expect(values.get('session')).toContain('refresh-1');
  });

  it('signs out on this phone without a connection, but not everywhere', async () => {
    const manager = await restarted();
    manager.open();
    fetcher.mockRejectedValue(new TypeError('Network request failed'));
    await expect(manager.signOutEverywhere()).rejects.toMatchObject({ code: 'offline' });
    expect(manager.getState().status).toBe('open');
    await manager.signOut();
    expect(manager.getState().status).toBe('signedOut');
  });

  it('opens with a password, ends the old session and keeps the fingerprint choice', async () => {
    const manager = await restarted();
    await manager.setBiometrics(true);
    fetcher
      .mockResolvedValueOnce(json(tokens(3)))
      .mockResolvedValueOnce(json(tokens(2)))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    await manager.openWithPassword('yam harvest in kumasi');
    expect(calls()).toEqual(['auth/sign-in', 'auth/refresh', 'auth/sign-out']);
    expect(fetcher.mock.calls[0]?.[1].body).toBe(
      JSON.stringify({ email: 'a@b.com', password: 'yam harvest in kumasi' }),
    );
    expect(manager.getState()).toMatchObject({ status: 'open', biometrics: true });
    expect(values.get('session')).toContain('refresh-3');
  });
});
