import { describe, expect, it, vi } from 'vitest';

vi.mock('expo-secure-store', () => ({
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 0,
  getItemAsync: vi.fn(),
  setItemAsync: vi.fn(),
  deleteItemAsync: vi.fn(),
}));

import {
  createChunkedSecureStorage,
  type KeyValueSecureBackend,
} from '@/lib/secure-storage';

function createInMemoryBackend(): {
  backend: KeyValueSecureBackend;
  store: Map<string, string>;
} {
  const store = new Map<string, string>();
  return {
    store,
    backend: {
      async getItemAsync(key: string) {
        return store.get(key) ?? null;
      },
      async setItemAsync(key: string, value: string) {
        if (value.length > 2048) {
          throw new Error('SecureStore 2048-byte limit exceeded');
        }
        store.set(key, value);
      },
      async deleteItemAsync(key: string) {
        store.delete(key);
      },
    },
  };
}

describe('ChunkedSecureStoreAdapter', () => {
  it('stores and retrieves small payloads without chunking', async () => {
    const { backend, store } = createInMemoryBackend();
    const storage = createChunkedSecureStorage(backend);

    await storage.setItem('sb-session-token', 'short-value');
    expect(await storage.getItem('sb-session-token')).toBe('short-value');
    expect(store.size).toBe(2); // value + tracked index
  });

  it('transparently chunks >2048-byte Supabase JWT sessions below 2048 bytes per key', async () => {
    const { backend, store } = createInMemoryBackend();
    const storage = createChunkedSecureStorage(backend);

    const largeJwtSession = JSON.stringify({
      access_token: 'a'.repeat(2400),
      refresh_token: 'r'.repeat(1600),
      user: { id: 'user-123', email: 'ba@branhox.com' },
    });
    expect(largeJwtSession.length).toBeGreaterThan(4000);

    await storage.setItem('sb-xlvbpiapoewmfhmimqkx-auth-token', largeJwtSession);
    expect(await storage.getItem('sb-xlvbpiapoewmfhmimqkx-auth-token')).toBe(
      largeJwtSession
    );

    // Every physical entry in Android Keystore must remain <= 2048 bytes
    for (const val of store.values()) {
      expect(val.length).toBeLessThanOrEqual(2048);
    }
  });

  it('deterministically wipes every encrypted chunk on clearAll() (logout/session expiry)', async () => {
    const { backend, store } = createInMemoryBackend();
    const storage = createChunkedSecureStorage(backend);

    await storage.setItem('session:primary', 'x'.repeat(5500));
    await storage.setItem('session:verifier', 'code-verifier-123');
    expect(store.size).toBeGreaterThan(4);

    await storage.clearAll();
    expect(store.size).toBe(0);
    expect(await storage.getItem('session:primary')).toBeNull();
    expect(await storage.getItem('session:verifier')).toBeNull();
  });
});
