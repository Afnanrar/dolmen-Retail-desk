import * as SecureStore from 'expo-secure-store';

/**
 * Chunked Expo SecureStore storage adapter for Supabase Auth sessions.
 *
 * Security Properties:
 *   - Stores authentication tokens strictly in hardware-backed Android Keystore
 *     (via expo-secure-store) — NEVER falls back to plaintext AsyncStorage.
 *   - Transparently chunks values larger than 1,800 bytes so Supabase JWT
 *     session payloads stay safely beneath SecureStore's 2,048-byte per-key limit.
 *   - Tracks stored keys so logout / session invalidation deterministically
 *     wipes all encrypted chunks.
 */

const CHUNK_SIZE = 1800;
const KEY_PREFIX = 'rd_auth_';
const TRACKED_KEYS_INDEX = 'rd_auth_tracked_keys';

export interface KeyValueSecureBackend {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
  deleteItemAsync(key: string): Promise<void>;
}

const defaultExpoBackend: KeyValueSecureBackend = {
  getItemAsync: (key) =>
    SecureStore.getItemAsync(key, {
      keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
    }),
  setItemAsync: (key, value) =>
    SecureStore.setItemAsync(key, value, {
      keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
    }),
  deleteItemAsync: (key) => SecureStore.deleteItemAsync(key),
};

function sanitizeKey(rawKey: string): string {
  // SecureStore keys allow only alphanumeric characters, ".", "-", and "_"
  const cleaned = rawKey.replace(/[^A-Za-z0-9._-]/g, '_');
  return `${KEY_PREFIX}${cleaned}`;
}

export function createChunkedSecureStorage(
  backend: KeyValueSecureBackend = defaultExpoBackend
) {
  async function readTrackedKeys(): Promise<string[]> {
    const raw = await backend.getItemAsync(TRACKED_KEYS_INDEX);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? parsed.filter((x): x is string => typeof x === 'string')
        : [];
    } catch {
      return [];
    }
  }

  async function writeTrackedKeys(keys: string[]): Promise<void> {
    const unique = Array.from(new Set(keys));
    if (unique.length === 0) {
      await backend.deleteItemAsync(TRACKED_KEYS_INDEX);
      return;
    }
    await backend.setItemAsync(TRACKED_KEYS_INDEX, JSON.stringify(unique));
  }

  async function removeItem(rawKey: string): Promise<void> {
    const baseKey = sanitizeKey(rawKey);
    const countRaw = await backend.getItemAsync(`${baseKey}.count`);
    const count = countRaw ? Number.parseInt(countRaw, 10) : 0;

    if (Number.isFinite(count) && count > 0) {
      for (let i = 0; i < count; i += 1) {
        await backend.deleteItemAsync(`${baseKey}.chunk.${i}`);
      }
      await backend.deleteItemAsync(`${baseKey}.count`);
    }
    await backend.deleteItemAsync(baseKey);

    const tracked = await readTrackedKeys();
    if (tracked.includes(rawKey)) {
      await writeTrackedKeys(tracked.filter((k) => k !== rawKey));
    }
  }

  async function getItem(rawKey: string): Promise<string | null> {
    const baseKey = sanitizeKey(rawKey);
    const countRaw = await backend.getItemAsync(`${baseKey}.count`);
    if (countRaw) {
      const count = Number.parseInt(countRaw, 10);
      if (!Number.isFinite(count) || count <= 0) return null;
      const chunks: string[] = [];
      for (let i = 0; i < count; i += 1) {
        const part = await backend.getItemAsync(`${baseKey}.chunk.${i}`);
        if (part === null) return null;
        chunks.push(part);
      }
      return chunks.join('');
    }
    return backend.getItemAsync(baseKey);
  }

  async function setItem(rawKey: string, value: string): Promise<void> {
    // Clean any stale chunks before writing
    await removeItem(rawKey);

    const baseKey = sanitizeKey(rawKey);
    if (value.length <= CHUNK_SIZE) {
      await backend.setItemAsync(baseKey, value);
    } else {
      const chunks: string[] = [];
      for (let i = 0; i < value.length; i += CHUNK_SIZE) {
        chunks.push(value.slice(i, i + CHUNK_SIZE));
      }
      for (let i = 0; i < chunks.length; i += 1) {
        await backend.setItemAsync(`${baseKey}.chunk.${i}`, chunks[i] ?? '');
      }
      await backend.setItemAsync(`${baseKey}.count`, String(chunks.length));
    }

    const tracked = await readTrackedKeys();
    tracked.push(rawKey);
    await writeTrackedKeys(tracked);
  }

  async function clearAll(): Promise<void> {
    const tracked = await readTrackedKeys();
    for (const rawKey of tracked) {
      await removeItem(rawKey);
    }
    await backend.deleteItemAsync(TRACKED_KEYS_INDEX);
  }

  return {
    getItem,
    setItem,
    removeItem,
    clearAll,
  };
}

export const chunkedSecureStore = createChunkedSecureStorage();
