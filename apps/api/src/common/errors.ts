import type { ApiError } from '@almafarms/shared';
import { HttpException, HttpStatus } from '@nestjs/common';

/** An error the apps can act on by `code` and show by `message`. */
export class AppError extends HttpException {
  constructor(status: HttpStatus, code: string, message: string, fields?: ApiError['fields']) {
    const body: ApiError = fields ? { code, message, fields } : { code, message };
    super(body, status);
  }
}

export const badRequest = (code: string, message: string) =>
  new AppError(HttpStatus.BAD_REQUEST, code, message);
export const unauthorized = (code: string, message: string) =>
  new AppError(HttpStatus.UNAUTHORIZED, code, message);
export const forbidden = () =>
  new AppError(HttpStatus.FORBIDDEN, 'forbidden', 'You do not have access to this');
export const notFound = (message: string) =>
  new AppError(HttpStatus.NOT_FOUND, 'not_found', message);
export const conflict = (code: string, message: string) =>
  new AppError(HttpStatus.CONFLICT, code, message);
