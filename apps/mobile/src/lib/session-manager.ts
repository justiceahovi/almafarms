import type { Account, ApiError, SessionTokens } from '@almafarms/shared';
import type { Storage } from './storage';

/** An error with a message that can be shown as it is. */
export class ApiFailure extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly fields: Record<string, string> = {},
  ) {
    super(message);
  }
}

/** `body` is sent as JSON. `file` is sent as it is. */
export interface RequestOptions {
  body?: object;
  file?: Uint8Array<ArrayBuffer>;
}

export interface SessionState {
  /** `locked`: signed in, waiting for a fingerprint, face or password. */
  status: 'loading' | 'signedOut' | 'locked' | 'open';
  account: Account | null;
  biometrics: boolean;
}

interface Saved {
  refreshToken: string;
  account: Account;
  biometrics: boolean;
}

type Fetcher = (url: string, init: RequestInit) => Promise<Response>;

const KEY = 'session';
const SIGNED_OUT: SessionState = { status: 'signedOut', account: null, biometrics: false };

/** Holds the tokens, renews them and tells the screens who is signed in. */
export class SessionManager {
  private state: SessionState = { ...SIGNED_OUT, status: 'loading' };
  private saved: Saved | null = null;
  /** Kept in memory only. */
  private access: { token: string; expiresAt: number } | null = null;
  private renewing: Promise<string> | null = null;
  private readonly listeners = new Set<() => void>();

  constructor(
    private readonly baseUrl: string,
    private readonly storage: Storage,
    private readonly fetcher: Fetcher = (url, init) => fetch(url, init),
  ) {}

  getState = (): SessionState => this.state;

  /** The full address of something on the server. */
  url = (path: string): string => `${this.baseUrl}/v1/${path}`;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** Opening the app always starts locked. */
  async load(): Promise<void> {
    try {
      const value = await this.storage.get(KEY);
      this.saved = value ? (JSON.parse(value) as Saved) : null;
    } catch {
      // Unreadable, for example after moving to a new phone. Signing in again fixes it.
      this.saved = null;
    }
    this.setState(
      this.saved
        ? { status: 'locked', account: this.saved.account, biometrics: this.saved.biometrics }
        : SIGNED_OUT,
    );
  }

  async start(tokens: SessionTokens): Promise<void> {
    await this.keep(tokens, false);
    this.open();
  }

  lock(): void {
    if (this.state.status === 'open') this.setState({ ...this.state, status: 'locked' });
  }

  /** Call after the phone has recognised its owner. */
  open(): void {
    if (!this.saved) return;
    const { account, biometrics } = this.saved;
    this.setState({ status: 'open', account, biometrics });
  }

  async openWithPassword(password: string): Promise<void> {
    if (!this.saved) return;
    const { account, biometrics } = this.saved;
    const tokens = await this.send<SessionTokens>('auth/sign-in', {
      body: { phone: account.phone, password },
    });
    // The new session replaces the old one, which would otherwise stay usable for weeks.
    await this.request('auth/sign-out', { body: {} }).catch(() => undefined);
    await this.keep(tokens, biometrics);
    this.open();
  }

  async setBiometrics(biometrics: boolean): Promise<void> {
    if (!this.saved) return;
    this.saved = { ...this.saved, biometrics };
    await this.storage.set(KEY, JSON.stringify(this.saved));
    this.setState({ ...this.state, biometrics });
  }

  /** Signs out on this phone even when the server cannot be reached. */
  async signOut(): Promise<void> {
    await this.request('auth/sign-out', { body: {} }).catch(() => undefined);
    await this.forget();
  }

  /** Must reach the server, so a failure is reported and not hidden. */
  async signOutEverywhere(): Promise<void> {
    await this.request('auth/sign-out-everywhere', { body: {} });
    await this.forget();
  }

  /** A request as the signed-in person. */
  async request<T = void>(path: string, options: RequestOptions = {}): Promise<T> {
    const token =
      this.access && this.access.expiresAt > Date.now() ? this.access.token : await this.renew();
    try {
      return await this.send<T>(path, { ...options, token });
    } catch (error) {
      if (!(error instanceof ApiFailure) || error.code !== 'session_expired') throw error;
      // The phone's clock may be wrong, or the session was ended elsewhere. Renewing tells which.
      return this.send<T>(path, { ...options, token: await this.renew() });
    }
  }

  /** A request that needs no sign-in, or `request` with its token. */
  async send<T = void>(
    path: string,
    options: RequestOptions & { token?: string } = {},
  ): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(
      () => {
        controller.abort();
        // Photos can take a while on a slow mobile network.
      },
      options.file ? 120_000 : 20_000,
    );
    try {
      const response = await this.fetcher(this.url(path), {
        method: options.body || options.file ? 'POST' : 'GET',
        headers: {
          'Content-Type': options.file ? 'application/octet-stream' : 'application/json',
          ...(options.token && { Authorization: `Bearer ${options.token}` }),
        },
        signal: controller.signal,
        ...(options.body && { body: JSON.stringify(options.body) }),
        ...(options.file && { body: options.file }),
      });
      if (response.status === 204) return undefined as T;
      const body: unknown = await response.json();
      if (response.ok) return body as T;
      const error = body as Partial<ApiError>;
      throw error.code && error.message
        ? new ApiFailure(error.code, error.message, error.fields)
        : new ApiFailure('unknown', 'Something went wrong. Try again in a moment.');
    } catch (error) {
      if (error instanceof ApiFailure) throw error;
      throw new ApiFailure('offline', 'We could not connect. Check your internet and try again.');
    } finally {
      clearTimeout(timer);
    }
  }

  /** One renewal at a time, because each refresh token works once. */
  private renew(): Promise<string> {
    this.renewing ??= this.renewOnce().finally(() => {
      this.renewing = null;
    });
    return this.renewing;
  }

  private async renewOnce(): Promise<string> {
    if (!this.saved) throw new ApiFailure('session_expired', 'Sign in again to continue');
    const { refreshToken, biometrics } = this.saved;
    try {
      const tokens = await this.send<SessionTokens>('auth/refresh', { body: { refreshToken } });
      await this.keep(tokens, biometrics);
      return tokens.accessToken;
    } catch (error) {
      if (error instanceof ApiFailure && error.code === 'session_expired') await this.forget();
      throw error;
    }
  }

  private async keep(tokens: SessionTokens, biometrics: boolean): Promise<void> {
    this.saved = { refreshToken: tokens.refreshToken, account: tokens.account, biometrics };
    this.access = {
      token: tokens.accessToken,
      expiresAt: Date.now() + (tokens.accessExpiresInSeconds - 30) * 1000,
    };
    await this.storage.set(KEY, JSON.stringify(this.saved));
  }

  private async forget(): Promise<void> {
    this.saved = null;
    this.access = null;
    await this.storage.remove(KEY);
    this.setState(SIGNED_OUT);
  }

  private setState(state: SessionState): void {
    this.state = state;
    for (const listener of this.listeners) listener();
  }
}
