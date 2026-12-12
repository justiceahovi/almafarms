import { Prisma } from '../generated/prisma/client.js';

/** The database refused a second row with the same unique value. */
export const isDuplicate = (error: unknown): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
