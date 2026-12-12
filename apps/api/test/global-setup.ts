import { execSync } from 'node:child_process';
import './env.js';

/** Starts every run from an empty database built from the real migrations. */
export default function setup(): void {
  const url = new URL(process.env.DATABASE_URL ?? '');
  if (!url.pathname.endsWith('_test')) throw new Error('Refusing to reset a non-test database');
  const run = (command: string, input?: string) =>
    execSync(command, { input, stdio: ['pipe', 'pipe', 'inherit'], env: process.env });
  // Creates the database when it is missing.
  run('npx prisma migrate deploy');
  run('npx prisma db execute --stdin', 'DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  run('npx prisma migrate deploy');
}
