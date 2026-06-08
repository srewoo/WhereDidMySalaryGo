import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  defaultStore,
  loadSettings,
  saveSettings,
  type KeyValueStore,
} from './settings';

function fakeStore(initial?: Record<string, unknown>): KeyValueStore {
  const map = new Map<string, unknown>(Object.entries(initial ?? {}));
  return {
    get: (key) => Promise.resolve(map.get(key)),
    set: (key, value) => {
      map.set(key, value);
      return Promise.resolve();
    },
  };
}

describe('settings store', () => {
  let store: KeyValueStore;
  beforeEach(() => {
    store = fakeStore();
  });

  it('should return defaults when nothing is stored', async () => {
    expect(await loadSettings(store)).toEqual(DEFAULT_SETTINGS);
  });

  it('should fall back to defaults for corrupt stored data', async () => {
    const corrupt = fakeStore({ 'wdmsg:settings': { aiProvider: 'bogus' } });
    expect(await loadSettings(corrupt)).toEqual(DEFAULT_SETTINGS);
  });

  it('should persist a patch and merge over current settings', async () => {
    const saved = await saveSettings({ apiKey: 'sk-ant-xxx', plan: 'premium' }, store);
    expect(saved.apiKey).toBe('sk-ant-xxx');
    expect(saved.plan).toBe('premium');
    expect(saved.aiProvider).toBe(DEFAULT_SETTINGS.aiProvider);
    // round-trips through storage
    expect(await loadSettings(store)).toEqual(saved);
  });

  it('should clamp the scan window to the 366-day ceiling on save', async () => {
    const saved = await saveSettings({ scanDays: 5000 }, store);
    expect(saved.scanDays).toBe(366);
  });

  it('should reject an invalid provider on save', async () => {
    await expect(
      // @ts-expect-error — deliberately invalid provider for the test
      saveSettings({ aiProvider: 'nope' }, store),
    ).rejects.toThrow();
  });
});

describe('defaultStore adapter', () => {
  const originalChrome = (globalThis as { chrome?: unknown }).chrome;
  afterEach(() => {
    (globalThis as { chrome?: unknown }).chrome = originalChrome;
  });

  it('should fall back to an in-memory store when chrome is absent', async () => {
    (globalThis as { chrome?: unknown }).chrome = undefined;
    const store = defaultStore();
    await store.set('k', 42);
    expect(await store.get('k')).toBe(42);
  });

  it('should use chrome.storage.local when available', async () => {
    const backing = new Map<string, unknown>();
    (globalThis as { chrome?: unknown }).chrome = {
      storage: {
        local: {
          get: (key: string) => Promise.resolve({ [key]: backing.get(key) }),
          set: (obj: Record<string, unknown>) => {
            for (const [k, v] of Object.entries(obj)) backing.set(k, v);
            return Promise.resolve();
          },
        },
      },
    };
    const store = defaultStore();
    await store.set('wdmsg:settings', { hello: 'world' });
    expect(await store.get('wdmsg:settings')).toEqual({ hello: 'world' });
    expect(backing.get('wdmsg:settings')).toEqual({ hello: 'world' });
  });
});
