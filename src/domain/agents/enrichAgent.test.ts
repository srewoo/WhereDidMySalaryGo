import { describe, expect, it, vi } from 'vitest';
import { createLlmEnricher } from './enrichAgent';
import type { LlmClient } from '../llm/client';
import type { CandidateEmail } from './types';

function candidate(over: Partial<CandidateEmail>): CandidateEmail {
  return {
    id: 'e1',
    from: 'weird-sender@pay.example',
    subject: 'Payment',
    snippet: 'thanks',
    date: '2026-06-03',
    kind: 'expense',
    signal: 'x',
    ...over,
  };
}

function client(reply: string): LlmClient {
  return {
    complete: vi.fn().mockResolvedValue(reply),
    verifyKey: vi.fn().mockResolvedValue({ ok: true }),
  };
}

describe('createLlmEnricher', () => {
  it('should turn model output into transactions, using email date/kind', async () => {
    const enrich = createLlmEnricher(
      client('{"items":[{"emailId":"e1","merchant":"Acme","amount":250,"currency":"INR"}]}'),
    );
    const out = await enrich([candidate({})]);
    expect(out).toEqual([
      {
        emailId: 'e1',
        merchant: 'Acme',
        amount: 250,
        currency: 'INR',
        date: '2026-06-03',
        kind: 'expense',
        description: 'Payment thanks',
      },
    ]);
  });

  it('should let the model override the kind (e.g. flips a mis-tagged credit to income)', async () => {
    // Discovery guessed "expense"; the model reads the body and says "income".
    const enrich = createLlmEnricher(
      client('{"items":[{"emailId":"e1","merchant":"Acme Payroll","amount":100000,"currency":"INR","kind":"income"}]}'),
    );
    const out = await enrich([candidate({ kind: 'expense' })]);
    expect(out[0]).toMatchObject({ merchant: 'Acme Payroll', amount: 100000, kind: 'income' });
  });

  it('should keep the discovery kind when the model omits it', async () => {
    const enrich = createLlmEnricher(
      client('{"items":[{"emailId":"e1","merchant":"Acme","amount":250,"currency":"INR"}]}'),
    );
    const out = await enrich([candidate({ kind: 'income' })]);
    expect(out[0]).toMatchObject({ kind: 'income' });
  });

  it('should drop items referencing emails it was never given (no hallucinated ids)', async () => {
    const enrich = createLlmEnricher(
      client('{"items":[{"emailId":"ghost","merchant":"X","amount":1,"currency":"INR"}]}'),
    );
    expect(await enrich([candidate({ id: 'e1' })])).toEqual([]);
  });

  it('should return nothing on malformed model output', async () => {
    const enrich = createLlmEnricher(client('not json'));
    expect(await enrich([candidate({})])).toEqual([]);
  });

  it('should drop a batch whose JSON is valid but fails the schema', async () => {
    // Well-formed JSON, but items miss required fields (no merchant/amount).
    const enrich = createLlmEnricher(client('{"items":[{"emailId":"e1"}]}'));
    expect(await enrich([candidate({})])).toEqual([]);
  });

  it('should not abort when a batch call throws', async () => {
    const bad: LlmClient = {
      complete: vi.fn().mockRejectedValue(new Error('429')),
      verifyKey: vi.fn(),
    };
    expect(await createLlmEnricher(bad)([candidate({})])).toEqual([]);
  });

  it('should do nothing for an empty candidate list', async () => {
    const c = client('{"items":[]}');
    expect(await createLlmEnricher(c)([])).toEqual([]);
    expect(c.complete).not.toHaveBeenCalled();
  });
});
