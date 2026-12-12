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

/** "12,000.50" becomes 1200050. NaN when it is not an amount. */
export function parsePesewas(text: string): number {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text.replace(/[,\s]/g, ''));
  return match ? Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0')) : NaN;
}

/** 1200050 becomes "12000.50", and whole cedis lose the ".00". */
export const pesewasInput = (pesewas: number | null): string =>
  pesewas === null ? '' : (pesewas / 100).toFixed(2).replace(/\.00$/, '');
