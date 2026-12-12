import type { Storage } from './storage';

// The browser version is only a preview for development. It forgets the session on reload
// instead of leaving tokens where scripts can read them.
const values = new Map<string, string>();

export const storage: Storage = {
  get: (key) => Promise.resolve(values.get(key) ?? null),
  set: (key, value) => Promise.resolve(void values.set(key, value)),
  remove: (key) => Promise.resolve(void values.delete(key)),
};
