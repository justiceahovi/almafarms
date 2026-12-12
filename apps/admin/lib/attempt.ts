import 'server-only';
import { revalidatePath } from 'next/cache';
import { unstable_rethrow } from 'next/navigation';
import { ApiFailure } from './api';

export interface ActionResult {
  error?: string;
}

/** Runs a change, then shows the new state under `path` or an error that is safe to show. */
export async function attempt<T extends ActionResult>(
  path: string,
  work: () => Promise<T | void>,
): Promise<T | ActionResult> {
  try {
    const result = await work();
    revalidatePath(path, 'layout');
    return result ?? {};
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof ApiFailure) return { error: error.message };
    console.error(error);
    return { error: 'We could not reach the server. Try again in a moment.' };
  }
}
