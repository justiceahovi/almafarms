'use server';

import type { InviteDetails, SessionTokens, StaffSignIn } from '@almafarms/shared';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import QRCode from 'qrcode';
import { ApiFailure, api } from './api';
import { ACCESS_COOKIE, REFRESH_COOKIE, sessionCookies } from './session';

export interface SignInState {
  ticket?: string;
  error?: string;
  email?: string;
}

const text = (form: FormData, name: string): string => {
  const value = form.get(name);
  return typeof value === 'string' ? value : '';
};

const post = <T>(path: string, body: object) =>
  api<T>(path, { method: 'POST', body, anonymous: true });

function messageOf(error: unknown): string {
  if (error instanceof ApiFailure) return error.message;
  console.error(error);
  return 'We could not reach the server. Try again in a moment.';
}

async function start(tokens: SessionTokens): Promise<void> {
  const jar = await cookies();
  for (const cookie of sessionCookies(tokens)) jar.set(cookie);
}

export async function signIn(state: SignInState, form: FormData): Promise<SignInState> {
  if (form.has('restart')) return {};
  try {
    if (!state.ticket) {
      const email = text(form, 'email');
      try {
        const result = await post<StaffSignIn>('auth/staff/sign-in', {
          email,
          password: text(form, 'password'),
        });
        if ('ticket' in result) return result;
        await start(result);
      } catch (error) {
        return { email, error: messageOf(error) };
      }
    } else {
      await start(
        await post<SessionTokens>('auth/staff/two-factor', {
          ticket: state.ticket,
          code: text(form, 'code'),
        }),
      );
    }
  } catch (error) {
    const expired = error instanceof ApiFailure && error.detail.code === 'ticket_expired';
    return { ...(!expired && { ticket: state.ticket }), error: messageOf(error) };
  }
  redirect('/');
}

export async function signOut(): Promise<void> {
  const jar = await cookies();
  // Signed out here even if the API cannot be reached.
  await api('auth/sign-out', { method: 'POST', body: {}, anonymous: false }).catch(() => undefined);
  jar.delete(ACCESS_COOKIE);
  jar.delete(REFRESH_COOKIE);
  redirect('/login');
}

export type InviteView = { error: string } | { details: InviteDetails; qr: string | null };

export async function openInvite(token: string): Promise<InviteView> {
  try {
    const details = await post<InviteDetails>('auth/staff/invite', { token });
    const uri = details.twoFactor?.uri;
    return { details, qr: uri ? await QRCode.toDataURL(uri, { width: 220, margin: 2 }) : null };
  } catch (error) {
    return { error: messageOf(error) };
  }
}

export async function acceptInvite(
  token: string,
  _: { error?: string },
  form: FormData,
): Promise<{ error?: string }> {
  const password = text(form, 'password');
  if (password !== text(form, 'repeat')) return { error: 'The two passwords are not the same' };
  try {
    await start(
      await post<SessionTokens>('auth/staff/invite/accept', {
        token,
        password,
        ...(form.has('code') && { code: text(form, 'code') }),
      }),
    );
  } catch (error) {
    return { error: messageOf(error) };
  }
  redirect('/');
}
