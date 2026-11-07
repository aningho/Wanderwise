/**
 * One-time migration from the old TripWise storage names.
 * The old prefix is intentionally kept here so existing trips and
 * preferences are not lost when the app is renamed.
 */
const OLD_PREFIX = "tripwise";
const NEW_PREFIX = "wanderwise";
let migrated = false;

export function migrateLegacyStorage(): void {
  if (typeof window === "undefined" || migrated) return;
  migrated = true;

  for (const storage of [window.localStorage, window.sessionStorage]) {
    try {
      const oldKeys: string[] = [];
      for (let index = 0; index < storage.length; index += 1) {
        const key = storage.key(index);
        if (key?.startsWith(OLD_PREFIX)) oldKeys.push(key);
      }

      for (const oldKey of oldKeys) {
        if (oldKey === `${OLD_PREFIX}:theme`) {
          storage.removeItem(oldKey);
          continue;
        }

        const newKey = `${NEW_PREFIX}${oldKey.slice(OLD_PREFIX.length)}`;
        const value = storage.getItem(oldKey);
        if (value !== null) {
          if (storage.getItem(newKey) === null) storage.setItem(newKey, value);
          storage.removeItem(oldKey);
        }
      }
    } catch {
      // Private browsing or disabled storage: keep the app usable.
    }
  }
}
