import 'server-only';
import type { Account, ApiError } from '@almafarms/shared';
import { cookies, headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { cache } from 'react';
import { callApi } from './call-api';
import { ACCESS_COOKIE } from './session';

/** An error from the API that is safe to show. */
export class ApiFailure extends Error {
  constructor(
    readonly status: number,
    readonly detail: ApiError,
  ) {
    super(detail.message);
  }
}

interface Options {
  method?: 'GET' | 'POST' | 'PATCH';
  body?: unknown;
  file?: Blob;
  /** For sign-in pages, where a 401 is an answer and not an ended session. */
  anonymous?: boolean;
}

export async function api<T>(path: string, options: Options = {}): Promise<T> {
  const token = options.anonymous ? undefined : (await cookies()).get(ACCESS_COOKIE)?.value;
  if (!options.anonymous && !token) redirect('/login');

  const response = await callApi(path, await headers(), { ...options, token });
  if (response.ok) {
    return (response.status === 204 ? undefined : await response.json()) as T;
  }
  if (response.status === 401 && !options.anonymous) redirect('/login');
  const detail = (await response.json().catch(() => null)) as Partial<ApiError> | null;
  throw new ApiFailure(response.status, {
    code: detail?.code ?? 'unknown',
    message: detail?.code && detail.message ? detail.message : 'Something went wrong. Try again.',
    ...(detail?.fields && { fields: detail.fields }),
  });
}

/** For a page about one thing. Shows "not found" for an id that is wrong or made up. */
export async function apiOrNotFound<T>(path: string): Promise<T> {
  try {
    return await api<T>(path);
  } catch (error) {
    if (error instanceof ApiFailure && [400, 404].includes(error.status)) notFound();
    throw error;
  }
}

/** The signed-in staff member. Asks the API once per page. */
export const currentStaff = cache(() => api<Account>('me'));
