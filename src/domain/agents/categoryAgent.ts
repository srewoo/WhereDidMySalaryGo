import type { Category } from '../types';
import type { CategorizedTransaction, ExtractedTransaction } from './types';

/**
 * Agent 4 — Category Classification.
 * Assigns each transaction one of the spend categories (see `CATEGORIES` in
 * domain/types.ts) using a deterministic merchant→category lookup. Unknown
 * merchants fall back to "Other" — NOT "Shopping", so an unclassified charge is
 * visibly unclassified instead of silently inflating the retail bucket.
 *
 * Order matters — first match wins. Entertainment is placed before Electronics,
 * Utility Bills and Shopping so brand collisions resolve correctly:
 * "Apple Music"/"Sony LIV"/"JioCinema"/"Amazon Prime Video" land in
 * Entertainment, while bare "Apple"/"Sony"/"Jio"/"Amazon" fall through to their
 * retail/telecom bucket. Needles are kept specific (no bare "rent", "premium",
 * "course" or "steam") to avoid matching incidental words in long email bodies.
 */
const RULES: ReadonlyArray<[readonly string[], Category]> = [
  [['swiggy', 'zomato', 'ubereats', 'uber eats', 'dominos', 'mcdonald', 'kfc', 'starbucks', 'bigbasket', 'blinkit', 'zepto', 'instamart', 'grocery', 'restaurant', 'cafe', 'eatfit', 'food'], 'Food'],
  [['emi', 'e.m.i', 'equated monthly', 'loan', 'bajaj finserv', 'bajaj', 'installment', 'instalment', 'repayment', 'nbfc', 'mutual fund', 'sip', 'credit card payment'], 'EMIs'],
  [['netflix', 'spotify', 'hotstar', 'disney', 'prime video', 'jiocinema', 'jio cinema', 'sonyliv', 'sony liv', 'zee5', 'youtube', 'audible', 'gaana', 'wynk', 'apple music', 'playstation', 'xbox', 'steampowered', 'bookmyshow', 'cinema', 'pvr', 'inox', 'nintendo', 'epic games', 'crunchyroll', 'hbo'], 'Entertainment'],
  [['airtel', 'jio', 'vodafone', 'bsnl', 'electricity', 'water', 'broadband', 'gas bill', 'bescom', 'dth', 'postpaid', 'recharge', 'utility', 'tata power', 'adani', 'bill payment'], 'Utility Bills'],
  [['house rent', 'rent paid', 'rent payment', 'monthly rent', 'landlord', 'nobroker', 'no broker', 'nestaway', 'rentomojo', 'lease rent'], 'Rent'],
  [['insurance', 'mediclaim', 'policybazaar', 'life insurance', 'health insurance', 'term plan', 'hdfc life', 'max life', 'icici pru', 'star health', 'acko', 'digit insurance', 'renew your policy'], 'Insurance'],
  [['hospital', 'clinic', 'pharmacy', 'pharmeasy', 'netmeds', 'medplus', 'practo', 'apollo', 'diagnostic', 'pathology', 'lab test', 'medical', 'doctor', '1mg', 'cult.fit', 'cure.fit', 'healthkart'], 'Healthcare'],
  [['udemy', 'coursera', 'byju', 'unacademy', 'vedantu', 'upgrad', 'scaler', 'simplilearn', 'great learning', 'khan academy', 'tuition fee', 'school fee', 'college fee', 'semester fee', 'course fee', 'university'], 'Education'],
  [['croma', 'reliance digital', 'apple', 'dell', 'samsung', 'lenovo', 'boat', 'sony', 'oneplus', 'noise', 'electronics', 'gadget'], 'Electronics'],
  [['makemytrip', 'irctc', 'indigo', 'goibibo', 'airbnb', 'booking', 'airlines', 'vistara', 'ola', 'uber', 'rapido', 'flight', 'hotel', 'redbus', 'cleartrip'], 'Travel'],
  [['amazon', 'flipkart', 'myntra', 'ajio', 'meesho', 'nykaa', 'tatacliq', 'shop', 'store'], 'Shopping'],
];

/** Cache of whole-word matchers, one per needle. */
const needleRe = new Map<string, RegExp>();

/**
 * Whole-word containment: `emi` matches "your emi" but NOT "premium"; `store`
 * matches "some store" but NOT "storage". A plain substring check (the old
 * behaviour) mis-bucketed "premium" → EMIs and "storage" → Shopping, so the
 * matcher uses word boundaries around each escaped needle.
 */
function matchesNeedle(key: string, needle: string): boolean {
  let re = needleRe.get(needle);
  if (!re) {
    const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    re = new RegExp(`\\b${escaped}\\b`, 'i');
    needleRe.set(needle, re);
  }
  return re.test(key);
}

/**
 * Classifies a transaction from any descriptive text — the merchant name AND
 * the email subject/snippet. Reading the email text (not just the sender) is
 * what catches an EMI/loan debit from a bank whose name isn't an EMI keyword
 * but whose subject says "EMI". Unknown text falls back to "Other".
 */
export function classifyCategory(text: string): Category {
  const key = text.toLowerCase();
  for (const [needles, category] of RULES) {
    if (needles.some((n) => matchesNeedle(key, n))) return category;
  }
  return 'Other';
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
      // Classify on merchant + email text so intent words in the subject count.
      category: classifyCategory(`${t.merchant} ${t.description ?? ''}`),
      amount: t.amount,
      currency: t.currency,
      date: t.date,
    }));
}
