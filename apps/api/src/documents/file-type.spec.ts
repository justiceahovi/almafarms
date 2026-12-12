import { expect, it } from 'vitest';
import { detectFileType } from './file-type.js';

it('goes by the content', () => {
  expect(detectFileType(Buffer.from([0xff, 0xd8, 0xff, 0xdb]))).toBe('image/jpeg');
  expect(detectFileType(Buffer.from('%PDF-1.4'))).toBe('application/pdf');
  expect(detectFileType(Buffer.from('<svg onload=alert(1)>'))).toBeNull();
  expect(detectFileType(Buffer.alloc(0))).toBeNull();
});
