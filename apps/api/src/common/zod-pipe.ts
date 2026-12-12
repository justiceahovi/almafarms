import { HttpStatus, type PipeTransform } from '@nestjs/common';
import type { z } from 'zod';
import { AppError } from './errors.js';

/** Checks a body or query against a shared schema: `@Body(new ZodPipe(signUpSchema))`. */
export class ZodPipe<T extends z.ZodType> implements PipeTransform<unknown, z.output<T>> {
  constructor(private readonly schema: T) {}

  transform(value: unknown): z.output<T> {
    const result = this.schema.safeParse(value ?? {});
    if (result.success) return result.data;
    const fields: Record<string, string> = {};
    for (const issue of result.error.issues)
      fields[issue.path.join('.') || 'form'] ??= issue.message;
    throw new AppError(
      HttpStatus.BAD_REQUEST,
      'invalid_input',
      Object.values(fields)[0] ?? 'Invalid input',
      fields,
    );
  }
}
