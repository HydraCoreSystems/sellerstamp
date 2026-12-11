import * as SecureStore from 'expo-secure-store';
import { Storage } from 'expo-sqlite/kv-store';
import { mergeCounters, readCounter, type Counter } from '../core/counter';

// Everything lives in a small SQLite file on the phone. Nothing leaves the device.
export function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = Storage.getItemSync(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

/** Writes a value. Returns false when the phone refused (storage full, locked), so a screen can say so. */
export function saveJson(key: string, value: unknown): boolean {
  try {
    Storage.setItemSync(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function removeJson(key: string): boolean {
  try {
    Storage.removeItemSync(key);
    return true;
  } catch {
    return false;
  }
}

export const KEYS = {
  profile: 'profile.v1',
  designs: 'designs.v1',
  entitlement: 'entitlement.v1',
  counter: 'stamps.v1',
  onboarded: 'onboarded.v1',
  ledger: 'ledger.v1',
} as const;

/**
 * The free stamp count is kept in secure storage (the iPhone Keychain, or Android's encrypted store) and
 * in the app's own storage. It is not promised to survive a reinstall: on iPhone the Keychain usually does,
 * on Android a reinstall or cleared data can reset it. It stays on this phone and is never sent anywhere.
 * If the Keychain cannot be read, the count falls back to the phone's own storage.
 */
export function loadCounter(): Counter {
  let secure: Counter | null = null;
  try {
    const raw = SecureStore.getItem(KEYS.counter);
    if (raw) secure = readCounter(JSON.parse(raw));
  } catch {
    // Fall through to the plain copy.
  }
  const plainRaw = loadJson<unknown>(KEYS.counter, null);
  const plain = plainRaw ? readCounter(plainRaw) : null;
  return mergeCounters(secure, plain);
}

/** Records the count. True when at least one copy was written. */
export function saveCounter(c: Counter): boolean {
  const text = JSON.stringify(c);
  let secure = false;
  try {
    SecureStore.setItem(KEYS.counter, text, { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY });
    secure = true;
  } catch {
    // Keep the plain copy below.
  }
  return saveJson(KEYS.counter, c) || secure;
}
