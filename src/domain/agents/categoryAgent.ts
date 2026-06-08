import type { Category } from '../types';
import type { CategorizedTransaction, ExtractedTransaction } from './types';

/**
 * Agent 4 — Category Classification.
 * Assigns each transaction one of the ten PRD categories using a deterministic
 * merchant→category lookup. Unknown merchants fall back to "Shopping".
 */

const RULES: ReadonlyArray<[readonly string[], Category]> = [
  [['swiggy', 'zomato', 'ubereats', 'uber eats', 'dominos', 'mcdonald', 'kfc', 'starbucks', 'eatfit', 'food'], 'Food'],
  [['amazon', 'flipkart', 'myntra', 'ajio', 'meesho', 'nykaa', 'shop'], 'Shopping'],
  [['uber', 'ola', 'rapido', 'lyft', 'metro', 'fuel', 'petrol'], 'Transportation'],
  [['makemytrip', 'irctc', 'indigo', 'goibibo', 'airbnb', 'booking', 'airlines', 'vistara'], 'Travel'],
  [['netflix', 'spotify', 'hotstar', 'prime video', 'youtube', 'audible', 'disney', 'jiocinema'], 'Entertainment'],
  [['chatgpt', 'openai', 'canva', 'adobe', 'google one', 'googleone', 'dropbox', 'onedrive', 'microsoft', 'github', 'notion', 'figma', 'icloud', 'apple'], 'Software'],
  [['coursera', 'udemy', 'unacademy', 'byju', 'duolingo', 'skillshare'], 'Education'],
  [['airtel', 'jio', 'vodafone', 'electricity', 'water', 'broadband', 'gas', 'bescom'], 'Utilities'],
  [['apollo', 'pharmeasy', 'practo', '1mg', 'pharmacy', 'hospital', 'medical'], 'Healthcare'],
  [['rent', 'housing', 'nobroker', 'maintenance', 'society'], 'Housing'],
];

export function classifyCategory(merchant: string): Category {
  const key = merchant.toLowerCase();
  for (const [needles, category] of RULES) {
    if (needles.some((n) => key.includes(n))) return category;
  }
  return 'Shopping';
}

/** Categorises expense transactions; income is handled separately upstream. */
export function categorizeTransactions(
  txns: readonly ExtractedTransaction[],
): CategorizedTransaction[] {
  return txns
    .filter((t) => t.kind === 'expense')
    .map((t) => ({
      id: t.emailId,
      emailId: t.emailId,
      merchant: t.merchant,
      category: classifyCategory(t.merchant),
      amount: t.amount,
      currency: t.currency,
      date: t.date,
    }));
}
