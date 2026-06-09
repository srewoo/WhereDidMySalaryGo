import { analyzeLeaks } from '../domain/money/analyze';
import { formatMoney, formatPercentDelta } from '../domain/money/currency';
import { hasFinancialData, type AppData } from '../data/appData';
import { Bar, Card, SectionTitle } from '../ui/atoms';
import { EmptyState, ScanningPill } from '../ui/EmptyState';

const CAT_COLORS = ['#ff9f1c', '#3b82f6', '#6c5ce7'];

export function DashboardScreen({
  data,
  now,
  scanDays = 30,
  onRescan,
  rescanning = false,
  lastScannedAt = null,
}: {
  data: AppData;
  now: Date;
  scanDays?: number;
  /** When provided (real connected inbox), shows a "Re-scan" control. */
  onRescan?: () => void;
  rescanning?: boolean;
  lastScannedAt?: string | null;
}) {
  const rescan = onRescan ? (
    <RescanBar onRescan={onRescan} rescanning={rescanning} lastScannedAt={lastScannedAt} />
  ) : null;

  if (!hasFinancialData(data)) {
    return (
      <div className="space-y-3.5">
        {rescan}
        <EmptyState
          icon="📊"
          title="No spending yet"
          body="We're digging through your receipts right now. Your salary-vs-spending breakdown lands here the moment we're done."
          action={<ScanningPill days={scanDays} />}
        />
      </div>
    );
  }

  // Format every figure in the scan's reported currency.
  const money = (n: number): string => formatMoney(n, data.currency);
  // This-month subscription spend, on the SAME calendar-month basis as `spend`
  // and `income` — not a normalized annual/12 figure, so the money-flow slices
  // and the headline all reconcile against one month of actual cash.
  const subsMonthly = data.subscriptionsSpend;
  // Saved = what's left after BOTH one-off spend and recurring subscriptions.
  const saved = data.income - data.spend - subsMonthly;
  // The savings rate is meaningful only when the report month actually has a
  // salary credit. Early-in-the-month scans have spend but no income yet — show
  // an explicit "awaiting salary" state instead of a misleading 0% / negative.
  const showSavings = data.hasIncome && data.income > 0;
  const savingsRate = showSavings ? Math.round((saved / data.income) * 100) : null;
  const report = analyzeLeaks(data.subscriptions, now);

  const spendPct = data.income > 0 ? (data.spend / data.income) * 100 : 0;
  const subsPct = data.income > 0 ? (subsMonthly / data.income) * 100 : 0;
  const savedPct = Math.max(0, 100 - spendPct - subsPct);

  const topCats = [...data.categories].sort((a, b) => b.amount - a.amount).slice(0, 3);
  const maxCat = Math.max(1, ...topCats.map((c) => c.amount));
  // Non-dominant currencies surfaced alongside the excluded-currency note, so
  // a USD-spending user sees their other-currency outflow rather than a silent gap.
  const otherCurrencies = data.currencyBreakdown.filter((c) => c.currency !== data.currency);

  return (
    <div className="space-y-3.5">
      {rescan}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#10243d] to-[#133a2c] p-5 text-white">
        <div className="text-[12px] font-semibold text-[#9fb6cf]">
          {showSavings ? 'Saved this month' : 'Spent so far'}
        </div>
        <div className="my-1 text-[34px] font-extrabold tracking-tight tabular">
          {money(showSavings ? saved : data.spend + subsMonthly)}
        </div>
        {showSavings ? (
          <div className="text-[12.5px] font-semibold text-[#b6f0d6]">↑ {savingsRate}% savings rate</div>
        ) : (
          <div className="text-[12.5px] font-semibold text-[#f3c98b]">
            No salary seen this period — savings rate unavailable
          </div>
        )}
        <div className="mt-4 flex gap-2.5">
          {[
            { v: money(data.income), l: 'Income' },
            { v: money(data.spend), l: 'Spent' },
            { v: money(subsMonthly), l: 'Subs' },
          ].map((m) => (
            <div key={m.l} className="flex-1 rounded-xl border border-white/10 bg-white/5 px-2.5 py-2.5">
              <b className="block text-[15px] tabular">{m.v}</b>
              <span className="text-[10.5px] text-[#9fb6cf]">{m.l}</span>
            </div>
          ))}
        </div>
      </section>

      <Card>
        <div className="mb-3 flex items-center justify-between">
          <SectionTitle>Money flow</SectionTitle>
          <span className="text-[11px] text-ink-faint">of {money(data.income)}</span>
        </div>
        <div className="flex h-3 overflow-hidden rounded-full bg-line">
          <i className="block h-full bg-danger" style={{ width: `${spendPct}%` }} />
          <i className="block h-full bg-violet" style={{ width: `${subsPct}%` }} />
          <i className="block h-full bg-brand" style={{ width: `${savedPct}%` }} />
        </div>
        <div className="mt-3 flex gap-4 text-[11.5px]">
          <Legend color="bg-danger" label="Spending" />
          <Legend color="bg-violet" label="Subscriptions" />
          <Legend color="bg-brand" label="Saved" />
        </div>
      </Card>

      <Card>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="grid h-[38px] w-[38px] place-items-center rounded-[11px] bg-danger-wash text-[17px]">
              🚨
            </div>
            <div>
              <b className="text-[13.5px]">Money Leak Score</b>
              <div className="text-[11.5px] text-ink-faint">{report.issueCount} issues to review</div>
            </div>
          </div>
          <div className="text-right">
            <b className="text-[22px] text-danger tabular">{report.leakScore}</b>
            <span className="block text-[10px] text-ink-faint">/100</span>
          </div>
        </div>
        <div className="mt-2">
          <Bar pct={report.leakScore} color="linear-gradient(90deg,#ff9f1c,#f0445a)" />
        </div>
      </Card>

      {topCats.length > 0 && (
        <div>
          <SectionTitle>Top categories</SectionTitle>
          <Card className="!py-1.5">
            {topCats.map((c, i) => (
              <div
                key={c.category}
                className="flex items-center gap-3 border-line py-2.5 [&:not(:first-child)]:border-t"
              >
                <div className="grid h-[38px] w-[38px] place-items-center rounded-[11px] bg-line text-[17px]">
                  {c.emoji}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[13.5px] font-semibold">{c.category}</div>
                  <div className="mt-1.5">
                    <Bar pct={(c.amount / maxCat) * 100} color={CAT_COLORS[i] ?? '#3b82f6'} />
                  </div>
                </div>
                <div className="text-right">
                  <b className="text-[13.5px] tabular">{money(c.amount)}</b>
                  <span className="block text-[11px] text-ink-faint">
                    {formatPercentDelta(c.deltaRatio)}
                  </span>
                </div>
              </div>
            ))}
          </Card>
        </div>
      )}

      {data.excludedCurrencyCount > 0 && (
        <p className="px-2.5 text-center text-[11px] leading-relaxed text-ink-faint">
          {data.excludedCurrencyCount} transaction
          {data.excludedCurrencyCount === 1 ? '' : 's'} in other currencies aren&apos;t included in
          the {data.currency} totals above
          {otherCurrencies.length > 0 ? (
            <>
              {' '}
              —{' '}
              {otherCurrencies
                .map((c) => {
                  const parts = [
                    c.spend > 0 ? `${formatMoney(c.spend, c.currency)} spent` : '',
                    c.income > 0 ? `${formatMoney(c.income, c.currency)} in` : '',
                  ].filter(Boolean);
                  return parts.join(', ');
                })
                .join(' · ')}
              .
            </>
          ) : (
            '.'
          )}
        </p>
      )}

      {data.excludedLargeExpenseCount > 0 && (
        <p className="px-2.5 text-center text-[11px] leading-relaxed text-ink-faint">
          {data.excludedLargeExpenseCount} large charge
          {data.excludedLargeExpenseCount === 1 ? ' was' : 's were'} set aside from the totals as a
          safety check (possible statement balances). Review them in your inbox if they were real
          purchases.
        </p>
      )}
    </div>
  );
}

function RescanBar({
  onRescan,
  rescanning,
  lastScannedAt,
}: {
  onRescan: () => void;
  rescanning: boolean;
  lastScannedAt: string | null;
}) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-[11.5px] text-ink-faint">
        {rescanning ? 'Scanning your inbox…' : lastScannedAt ? `Updated ${lastScannedAt}` : 'Up to date'}
      </span>
      <button
        type="button"
        onClick={onRescan}
        disabled={rescanning}
        aria-label="Re-scan inbox"
        className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-3 py-1.5 text-[12px] font-semibold text-ink-soft shadow-[0_2px_8px_-4px_rgba(13,22,45,0.18)] transition hover:bg-line disabled:opacity-60"
      >
        <span className={rescanning ? 'animate-spin' : ''}>↻</span>
        {rescanning ? 'Scanning…' : 'Re-scan'}
      </button>
    </div>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <i className={`block h-2.5 w-2.5 rounded-[3px] ${color}`} />
      {label}
    </span>
  );
}
