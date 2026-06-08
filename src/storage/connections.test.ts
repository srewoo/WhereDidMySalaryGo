import { describe, expect, it } from 'vitest';
import {
  loadConnections,
  removeConnection,
  saveConnection,
  type EmailConnection,
} from './connections';
import type { KeyValueStore } from './settings';

function fakeStore(): KeyValueStore {
  const map = new Map<string, unknown>();
  return {
    get: (k) => Promise.resolve(map.get(k)),
    set: (k, v) => {
      map.set(k, v);
      return Promise.resolve();
    },
  };
}

const google: EmailConnection = {
  provider: 'google',
  email: 'me@gmail.com',
  connectedAt: '2026-06-08',
  scopes: ['https://www.googleapis.com/auth/gmail.readonly'],
};

describe('connections store', () => {
  it('should start empty', async () => {
    expect(await loadConnections(fakeStore())).toEqual([]);
  });

  it('should add a connection and round-trip it', async () => {
    const store = fakeStore();
    await saveConnection(google, store);
    expect(await loadConnections(store)).toEqual([google]);
  });

  it('should replace an existing connection for the same provider', async () => {
    const store = fakeStore();
    await saveConnection(google, store);
    await saveConnection({ ...google, email: 'other@gmail.com' }, store);
    const all = await loadConnections(store);
    expect(all).toHaveLength(1);
    expect(all[0]!.email).toBe('other@gmail.com');
  });

  it('should keep providers independent', async () => {
    const store = fakeStore();
    await saveConnection(google, store);
    await saveConnection(
      { provider: 'microsoft', email: 'me@outlook.com', connectedAt: '2026-06-08', scopes: [] },
      store,
    );
    expect(await loadConnections(store)).toHaveLength(2);
  });

  it('should remove a connection', async () => {
    const store = fakeStore();
    await saveConnection(google, store);
    await removeConnection('google', store);
    expect(await loadConnections(store)).toEqual([]);
  });

  it('should ignore corrupt stored data', async () => {
    const store = fakeStore();
    await store.set('wdmsg:connections', { not: 'an array' });
    expect(await loadConnections(store)).toEqual([]);
  });
});
