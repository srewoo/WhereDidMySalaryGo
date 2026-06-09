import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SCAN_DAYS,
  MAX_SCAN_DAYS,
  clampScanDays,
  describeScanWindow,
  isWithinScanWindow,
  scanSince,
} from './scanWindow';

const NOW = new Date('2026-06-08T12:00:00Z');

describe('DEFAULT_SCAN_DAYS', () => {
  it('should default to a fast 30-day window (366 remains the ceiling)', () => {
    expect(DEFAULT_SCAN_DAYS).toBe(30);
    expect(MAX_SCAN_DAYS).toBe(366);
  });
});

describe('clampScanDays', () => {
  it('should cap anything above the 366-day ceiling', () => {
    expect(clampScanDays(1000)).toBe(MAX_SCAN_DAYS);
    expect(clampScanDays(367)).toBe(366);
  });

  it('should floor values below 1 day', () => {
    expect(clampScanDays(0)).toBe(1);
    expect(clampScanDays(-50)).toBe(1);
  });

  it('should pass valid values through, truncating fractions', () => {
    expect(clampScanDays(90)).toBe(90);
    expect(clampScanDays(180.9)).toBe(180);
  });

  it('should fall back to the default for non-finite input', () => {
    expect(clampScanDays(Number.NaN)).toBe(DEFAULT_SCAN_DAYS);
    expect(clampScanDays(Number.POSITIVE_INFINITY)).toBe(DEFAULT_SCAN_DAYS);
  });
});

describe('scanSince', () => {
  it('should compute now minus the window', () => {
    const since = scanSince(NOW, 366);
    expect(since.toISOString()).toBe('2025-06-07T12:00:00.000Z');
  });

  it('should clamp an over-large window to 366 days', () => {
    expect(scanSince(NOW, 5000).getTime()).toBe(scanSince(NOW, 366).getTime());
  });
});

describe('isWithinScanWindow', () => {
  it('should include an email inside the window', () => {
    expect(isWithinScanWindow(new Date('2026-03-01T00:00:00Z'), NOW, 366)).toBe(true);
  });

  it('should exclude an email older than the window', () => {
    expect(isWithinScanWindow(new Date('2024-01-01T00:00:00Z'), NOW, 366)).toBe(false);
  });

  it('should exclude future-dated emails', () => {
    expect(isWithinScanWindow(new Date('2026-12-31T00:00:00Z'), NOW, 366)).toBe(false);
  });

  it('should never read beyond 366 days even if a larger window is requested', () => {
    const old = new Date('2024-06-08T00:00:00Z'); // ~2 years back
    expect(isWithinScanWindow(old, NOW, 99999)).toBe(false);
  });
});

describe('describeScanWindow', () => {
  it('should render a human label clamped to the ceiling', () => {
    expect(describeScanWindow(366)).toBe('Last 366 days');
    expect(describeScanWindow(5000)).toBe('Last 366 days');
  });
});
