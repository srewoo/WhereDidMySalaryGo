import { describe, expect, it, vi } from 'vitest';
import {
  buildInsightMessages,
  generateInsights,
  parseInsights,
  type FinancialContext,
} from './insights';
import type { LlmClient } from '../llm/client';

const ctx: FinancialContext = {
  subscriptionCount: 14,
  monthlySubscriptionCost: 4800,
  potentialAnnualSavings: 9200,
  savingsRatePct: 28,
  topCategory: 'Food',
  topCategoryDeltaRatio: 0.34,
  currency: 'INR',
};

describe('buildInsightMessages', () => {
  it('should put instructions in system and data-only in user', () => {
    const msgs = buildInsightMessages(ctx);
    expect(msgs[0]!.role).toBe('system');
    expect(msgs[0]!.content).toMatch(/JSON/);
    expect(msgs[1]!.role).toBe('user');
    expect(msgs[1]!.content).toContain('Active subscriptions: 14');
    expect(msgs[1]!.content).toContain('+34%');
  });
});

describe('parseInsights', () => {
  it('should parse a clean JSON object', () => {
    expect(parseInsights('{"insights":["a","b"]}')).toEqual(['a', 'b']);
  });

  it('should strip ```json fences', () => {
    expect(parseInsights('```json\n{"insights":["x"]}\n```')).toEqual(['x']);
  });

  it('should fall back to bullet lines when not JSON', () => {
    expect(parseInsights('- one\n- two\n* three')).toEqual(['one', 'two', 'three']);
  });

  it('should cap at six insights', () => {
    const many = JSON.stringify({ insights: Array.from({ length: 10 }, (_, i) => `i${i}`) });
    // schema rejects >6, so JSON path fails → line fallback also caps at 6
    expect(parseInsights(many).length).toBeLessThanOrEqual(6);
  });
});

describe('generateInsights', () => {
  function fakeClient(reply: string): LlmClient {
    return {
      complete: vi.fn().mockResolvedValue(reply),
      verifyKey: vi.fn().mockResolvedValue({ ok: true }),
    };
  }

  it('should return parsed insights from the model', async () => {
    const client = fakeClient('{"insights":["Save more","Cut Audible"]}');
    expect(await generateInsights(client, ctx)).toEqual(['Save more', 'Cut Audible']);
  });

  it('should throw when the model returns nothing usable', async () => {
    const client = fakeClient('   ');
    await expect(generateInsights(client, ctx)).rejects.toThrow();
  });
});
