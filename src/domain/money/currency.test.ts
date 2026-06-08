import { describe, expect, it } from 'vitest';
import { formatMoney, formatMoneyCompact, formatPercentDelta } from './currency';

describe('formatMoney', () => {
  it('should format INR with Indian grouping and the ₹ symbol', () => {
    expect(formatMoney(7788)).toBe('₹7,788');
    expect(formatMoney(100000)).toBe('₹1,00,000');
  });

  it('should round to whole units', () => {
    expect(formatMoney(648.6)).toBe('₹649');
  });

  it('should treat non-finite input as zero', () => {
    expect(formatMoney(Number.NaN)).toBe('₹0');
  });
});

describe('formatMoneyCompact', () => {
  it('should compact large values', () => {
    expect(formatMoneyCompact(57600)).toMatch(/57\.6\s?K/);
  });
});

describe('formatPercentDelta', () => {
  it('should prefix positive deltas with +', () => {
    expect(formatPercentDelta(0.34)).toBe('+34%');
  });

  it('should keep the minus sign for negatives', () => {
    expect(formatPercentDelta(-0.08)).toBe('-8%');
  });

  it('should render zero without a sign', () => {
    expect(formatPercentDelta(0)).toBe('0%');
  });
});
