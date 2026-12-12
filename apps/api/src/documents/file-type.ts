const SIGNATURES: [contentType: string, start: number[]][] = [
  ['image/jpeg', [0xff, 0xd8, 0xff]],
  ['image/png', [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]],
  ['application/pdf', [0x25, 0x50, 0x44, 0x46, 0x2d]],
];

/** Looks at the file itself. What the sender calls it proves nothing. */
export const detectFileType = (content: Uint8Array): string | null =>
  SIGNATURES.find(([, start]) => start.every((byte, index) => content[index] === byte))?.[0] ??
  null;
