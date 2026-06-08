import { describe, expect, it } from 'vitest';
import { clearScan, loadScan, saveScan, scanToAppData } from './scanStore';
import type { KeyValueStore } from './settings';
import { makeSub } from '../test/fixtures';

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

const scan = {
  income: 100000,
  spend: 2780,
  subscriptions: [makeSub({ id: 'netflix' })],
  categories: [{ category: 'Food', emoji: '🍔', amount: 480, deltaRatio: 0 }],
  truncated: false,
};

describe('scanStore', () => {
  it('should return null when nothing is stored', async () => {
    expect(await loadScan(fakeStore())).toBeNull();
  });

  it('should round-trip a scan with its timestamp', async () => {
    const store = fakeStore();
    const saved = await saveScan(scan, '2026-06-08', store);
    expect(saved.scannedAt).toBe('2026-06-08');
    expect(await loadScan(store)).toEqual(saved);
  });

  it('should return null for corrupt data', async () => {
    const store = fakeStore();
    await store.set('wdmsg:scan', { income: 'lots' });
    expect(await loadScan(store)).toBeNull();
  });

  it('should clear a stored scan', async () => {
    const store = fakeStore();
    await saveScan(scan, '2026-06-08', store);
    await clearScan(store);
    expect(await loadScan(store)).toBeNull();
  });

  it('scanToAppData should expose the screen-facing shape', () => {
    const data = scanToAppData({ ...scan, scannedAt: '2026-06-08' });
    expect(data).toMatchObject({ income: 100000, spend: 2780 });
    expect(data.subscriptions).toHaveLength(1);
  });
});
