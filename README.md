# Where Did My Salary Go!! — Chrome Side-Panel Extension

AI personal-finance assistant. Reads receipt/subscription emails **read-only**, finds
subscriptions, money leaks, and where your salary goes. **Bring your own LLM key**
(OpenAI / Google / Anthropic). Scans the **last 30 days** of mail by default (configurable: 30 / 90 / 180 / 366).

## Stack

- **MV3 Chrome extension** with a React side panel
- **Vite 6** + **React 18** + **TypeScript (strict)** + **Tailwind CSS v4**
- **Vitest 4** (jsdom) for unit + component tests, **ESLint** (type-checked) + **Prettier**
- **0 known vulnerabilities** (`npm audit`)

## Quick start

```bash
npm install
npm run dev      # Vite dev server (UI preview at the printed URL)
npm run build    # → dist/  (loadable unpacked extension)
```

Load in Chrome: `chrome://extensions` → **Developer mode** → **Load unpacked** → select `dist/`.
Click the toolbar icon to open the side panel.

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Vite dev server |
| `npm run build` | `tsc -b` typecheck + production build to `dist/` |
| `npm run zip` | Build, then package `dist/` into `release/<name>-v<version>.zip` for the Chrome Web Store |
| `npm run typecheck` | Strict TS build, no emit |
| `npm run lint` | ESLint (type-checked rules) |
| `npm test` | Run all tests once |
| `npm run test:cov` | Tests + coverage (domain/storage gated ≥90%) |

## Architecture

```
src/
├── domain/            # Pure, fully-tested business logic (no React, no chrome)
│   ├── llm/           # Provider + model registry, BYO-key validation
│   ├── money/         # currency, subscriptions (annual cost, leak score), leaks, analyze
│   ├── scan/          # 366-day scan window
│   └── types.ts       # Zod schemas + types
├── storage/           # chrome.storage.local settings store (zod-validated, DI-testable)
├── ui/                # Presentational atoms + TopBar/TabBar
├── screens/           # Dashboard, Subscriptions, Leaks, Settings (BYO key), Coach
├── data/mock.ts       # Sample data drawn from the PRD
├── background.ts      # MV3 service worker (opens side panel)
└── App.tsx / main.tsx # Shell + entry
```

The **domain layer is framework-free and the safety-critical core** — it carries the
coverage gate. UI screens are thin and consume domain functions.

### Bring-your-own-key + live AI (`domain/llm/`, `domain/coach/`)

- `providers.ts` — registry of OpenAI / Google / Anthropic and their latest models,
  each tagged `free` or `premium` for plan gating (PRD §15).
- `validateKey.ts` — client-side key-shape validation per provider before any call.
- `transport.ts` — fetch with bounded retry (429/5xx), exponential backoff + jitter, and
  timeout (PRD §8 AI practices).
- `adapters.ts` — per-provider request building + response parsing (OpenAI Chat Completions,
  Anthropic Messages, Gemini generateContent).
- `client.ts` — `createLlmClient(provider, key, model)` with `complete()` and a live
  `verifyKey()` ping. Settings has a **Verify key** button; the Coach generates live
  insights via `domain/coach/insights.ts` (zod-validated output, graceful sample fallback).
- Keys live in `chrome.storage.local` (per-device, never synced).
  **TODO before production:** wrap the key with WebCrypto envelope encryption — see the
  note in `storage/settings.ts`.

### Email scan + the 6 agents (`domain/agents/`, `services/scanService.ts`)

The PRD's 6 agents run as a **client-side, deterministic pipeline** (no server — the
user's email token and LLM key never leave the device, per the privacy promise):

1. **Discovery** (`discoveryAgent.ts`) — keep only financial emails (receipts, invoices,
   renewals, salary credits) by sender/keyword heuristics.
2. **Merchant** (`merchantAgent.ts`) — extract merchant + amount + currency + date;
   ignores promo/refund/reversal amounts.
3. **Category** (`categoryAgent.ts`) — map each charge to a spend category (Food, Shopping,
   Electronics, Travel, Utility Bills, EMIs, Rent, Insurance, Healthcare, Education,
   Entertainment) with an explicit **Other** catch-all; whole-word matching.
4. **Subscription** (`subscriptionAgent.ts`) — infer monthly/quarterly/yearly cadence;
   high-churn categories need ≥3 charges to avoid false positives. A single-charge known
   service is tagged `cadenceConfidence: 'assumed'` and kept out of savings figures.
5. **Money Leak** (`leakAgent.ts`) — reuses `analyzeLeaks` (forgotten/duplicate/price-hike).
6. **Insight** (`insightAgent.ts`) — deterministic monthly report; the natural-language
   narrative is the AI Coach (BYO key).

`services/scanService.ts` fetches the inbox (within the scan window) via
`integrations/email/source.ts` (Gmail list+get / Graph) and runs the pipeline. Gmail is
**pre-filtered server-side** to financial mail (`buildGmailQuery`) so a scan downloads only
likely-relevant messages across the whole window, not the latest N of the entire inbox;
per-message detail fetches run with **bounded concurrency + retry**. Results persist in
`chrome.storage.local` (`storage/scanStore.ts`) so reopening shows the last scan; a fresh
connect triggers a scan and shows `ScanningScreen`.

Duplicate transactions (a merchant receipt **and** the bank's debit alert for the same
purchase) are collapsed by `dedupeTransactions` (kind + currency + amount + date), keeping the
richer non-bank merchant — bank alerts have their real merchant pulled from the body ("debited
… at Swiggy") and carry a `viaBankAlert` origin flag so the alert mirror is dropped **without
merging two genuinely distinct same-amount, same-day receipts**.

**Accuracy guarantees (tested):**
- **Single-charge known subscriptions** get an *assumed* monthly cadence
  (`cadenceConfidence: 'assumed'`). They are listed (UI shows "monthly (assumed)" + an `≈` on
  the annual figure) but **excluded from the leak score and potential-savings**, so a yearly
  plan seen once can't inflate the headline by up to 12×.
- **Amounts are read from the full decoded email body** (Gmail `format=full` MIME walk / Graph
  `body`, HTML stripped, up to 20k chars), not just the subject + snippet — bank/salary figures
  usually sit below the fold. The snippet is only a fallback for body-less mail.
- **Report month is the latest month that actually has income** (it falls back from an
  income-less current month), so an early-in-the-month scan doesn't compute a savings rate
  against a near-empty month. With no salary seen, the rate is `null` (UI: "savings rate
  unavailable") rather than a misleading 0%.
- **Whole-word category matching** + an explicit **Other** catch-all: unknown merchants are no
  longer dumped into Shopping, and "premium"/"storage" no longer mis-read as EMIs/Shopping.
- **Over-cap expenses** are excluded from totals but their **count is surfaced**
  (`excludedLargeExpenseCount`), never silently dropped.

**Pipeline limitations (tracked):**
- Single-currency totals — the dominant currency is used; transactions in other currencies are
  excluded from sums (no FX), but each currency's spend/income is surfaced via
  `currencyBreakdown` (not silent).
- Subscription cadence detection uses the full window; cash figures are a single report month.
- Re-scans refetch the window (no incremental/delta sync yet — needs transaction persistence).

### Read-only email connect (`domain/auth/`, `integrations/identity.ts`)

- OAuth **authorization-code flow with PKCE** (S256) for Google + Microsoft, **read-only
  scopes only** (`gmail.readonly`, `Mail.Read`) — verified by tests that reject any
  send/modify scope.
- `pkce.ts` matches the RFC 7636 test vector; `oauth.ts` builds the authorize URL and
  parses the redirect with a CSRF state check.
- `integrations/identity.ts` orchestrates the full connect (dependency-injected, so the
  flow is unit-tested end to end); `chromeIdentityDeps` is the thin real binding to
  `chrome.identity.launchWebAuthFlow`.
- Set OAuth client IDs via `.env.local` (see `.env.example`). Until set, the Connect
  buttons are disabled with a hint — no silent failure.

### 366-day scan window (`domain/scan/scanWindow.ts`)

`MAX_SCAN_DAYS = 366` is a hard ceiling: `clampScanDays` and `isWithinScanWindow`
guarantee no email older than 366 days is ever read, even if a larger window is requested.

## Security / privacy notes

- `manifest.json` requests only `sidePanel` + `storage`. No host permissions are bundled;
  email access (Gmail/Outlook OAuth, read-only) is added when the backend integration lands.
- API keys and PII are never logged.

## First-run behaviour

- A **fresh install shows the Welcome/onboarding screen** (connect Google/Microsoft, or
  "Explore with sample data") — never fabricated financials.
- After a real connect, the tabs render **empty states** (with a "Scanning the last 366
  days…" affordance and a CTA into Settings) until the backend scan returns data.
- **Sample data is opt-in** via demo mode; when on, an amber "🧪 Sample data · Exit demo"
  banner makes it unmistakable. Mock data never appears by default.
- The side panel **opens only for the tab whose icon you clicked**, not across every tab
  (handled in `background.ts` via `action.onClicked` + `sidePanel.open({ tabId })`).

## Branding

- `public/logo.svg` (master), `public/logo-wordmark.svg` (horizontal lockup), and the
  rasterised `public/icons/icon{16,48,128}.png` are generated from the SVG by
  `npm run` → `node scripts/gen-icons.mjs` (uses `sharp`).
- `Help` and `Privacy` are linked from the side-panel footer and ship as `help.html` /
  `privacy-policy.html`.

## Known issues

- None outstanding. `npm audit` is clean (Vite 6 + Vitest 4).
- Email connect requires real OAuth client IDs (`.env.local`); until then the Connect
  buttons are disabled with a visible hint, and demo mode is the way to explore the UI.
