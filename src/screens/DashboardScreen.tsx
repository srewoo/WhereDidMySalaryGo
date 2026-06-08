import { analyzeLeaks } from '../domain/money/analyze';
import { totalMonthlyCost } from '../domain/money/subscriptions';
import { formatMoney, formatPercentDelta } from '../domain/money/currency';
import { hasFinancialData, type AppData } from '../data/appData';
import { Bar, Card, SectionTitle } from '../ui/atoms';
import { EmptyState, ScanningPill } from '../ui/EmptyState';

const CAT_COLORS = ['#ff9f1c', '#3b82f6', '#6c5ce7'];

export function DashboardScreen({ data, now }: { data: AppData; now: Date }) {
  if (!hasFinancialData(data)) {
    return (
      <EmptyState
        icon="📊"
        title="No spending yet"
        body="We're digging through your receipts right now. Your salary-vs-spending breakdown lands here the moment we're done."
        action={<ScanningPill />}
      />
    );
  }

  const subsMonthly = Math.round(totalMonthlyCost(data.subscriptions));
  const saved = data.income - data.spend;
  const savingsRate = data.income > 0 ? Math.round((saved / data.income) * 100) : 0;
  const report = analyzeLeaks(data.subscriptions, now);

  const spendPct = data.income > 0 ? (data.spend / data.income) * 100 : 0;
  const subsPct = data.income > 0 ? (subsMonthly / data.income) * 100 : 0;
  const savedPct = Math.max(0, 100 - spendPct - subsPct);

  const topCats = [...data.categories].sort((a, b) => b.amount - a.amount).slice(0, 3);
  const maxCat = Math.max(1, ...topCats.map((c) => c.amount));

  return (
    <div className="space-y-3.5">
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#10243d] to-[#133a2c] p-5 text-white">
        <div className="text-[12px] font-semibold text-[#9fb6cf]">Saved this month</div>
        <div className="my-1 text-[34px] font-extrabold tracking-tight tabular">{formatMoney(saved)}</div>
        <div className="text-[12.5px] font-semibold text-[#b6f0d6]">↑ {savingsRate}% savings rate</div>
        <div className="mt-4 flex gap-2.5">
          {[
            { v: formatMoney(data.income), l: 'Income' },
            { v: formatMoney(data.spend), l: 'Spent' },
            { v: formatMoney(subsMonthly), l: 'Subs' },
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
          <span className="text-[11px] text-ink-faint">of {formatMoney(data.income)}</span>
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
                  <b className="text-[13.5px] tabular">{formatMoney(c.amount)}</b>
                  <span className="block text-[11px] text-ink-faint">
                    {formatPercentDelta(c.deltaRatio)}
                  </span>
                </div>
              </div>
            ))}
          </Card>
        </div>
      )}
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
