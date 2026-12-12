/** Adds the slashes while typing: 28021990 becomes 28/02/1990. */
export function formatDateInput(text: string): string {
  const digits = text.replace(/\D/g, '').slice(0, 8);
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join('/');
}

/** 28/02/1990 becomes 1990-02-28. Anything else is returned as it is, for the form to refuse. */
export const toIsoDate = (text: string): string =>
  text.replace(/^(\d{2})\/(\d{2})\/(\d{4})$/, '$3-$2-$1');

export const fromIsoDate = (date: string | null): string =>
  date ? date.split('-').reverse().join('/') : '';

const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');

/** "2026-12-31" becomes "31 Dec 2026", the same on every phone. Ghana is on UTC. */
export function formatDay(iso: string): string {
  const [year = '', month = '', day = ''] = iso.slice(0, 10).split('-');
  return `${Number(day)} ${MONTHS[Number(month) - 1] ?? ''} ${year}`;
}
