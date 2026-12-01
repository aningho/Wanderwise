/**
 * One-time, client-only migration from the old `tripwise:` storage keys to
 * `wanderwise:`. Runs before any storage read so nobody loses their form
 * choice, checklists or old guest trips.
 */

const OLD_PREFIX = "tripwise:";
const NEW_PREFIX = "wanderwise:";

let ran = false;

function migrateStorage(storage: Storage): void {
  const oldKeys: string[] = [];

  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (key?.startsWith(OLD_PREFIX)) oldKeys.push(key);
  }

  for (const oldKey of oldKeys) {
    const newKey = `${NEW_PREFIX}${oldKey.slice(OLD_PREFIX.length)}`;
    const value = storage.getItem(oldKey);

    // Never overwrite a newer key that already exists.
    if (value !== null && storage.getItem(newKey) === null) {
      storage.setItem(newKey, value);
    }
    storage.removeItem(oldKey);
  }
}

export function migrateLegacyStorage(): void {
  if (ran || typeof window === "undefined") return;
  ran = true;

  try {
    migrateStorage(window.localStorage);
    migrateStorage(window.sessionStorage);
  } catch {
    // Private browsing or blocked storage: the app still works without it.
  }
}
