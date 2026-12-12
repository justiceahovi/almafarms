import { cookies } from 'next/headers';
import { callApi } from '@/lib/call-api';
import { ACCESS_COOKIE } from '@/lib/session';

/** Passes an ID photo or proof through. The API checks the link, its age and who is asking. */
export async function GET(request: Request, { params }: { params: Promise<{ link: string }> }) {
  const { link } = await params;
  const token = (await cookies()).get(ACCESS_COOKIE)?.value;
  const reply = await callApi(`documents/${encodeURIComponent(link)}`, request.headers, { token });
  if (!reply.ok) {
    return new Response('This link has expired. Reload the page and try again.', {
      status: reply.status,
    });
  }
  const headers = new Headers({ 'Cache-Control': 'private, no-store' });
  for (const name of ['Content-Type', 'Content-Length', 'Content-Disposition']) {
    const value = reply.headers.get(name);
    if (value) headers.set(name, value);
  }
  return new Response(reply.body, { headers });
}
