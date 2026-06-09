import { annualCost, totalAnnualCost, totalMonthlyCost } from '../domain/money/subscriptions';
import { detectPriceIncrease, daysSince, forgottenThresholdFor } from '../domain/money/leaks';
import { formatMoney, formatPercentDelta } from '../domain/money/currency';
import type { Subscription } from '../domain/types';
import { Avatar, Card, Pill, SectionTitle } from '../ui/atoms';
import { EmptyState, ScanningPill } from '../ui/EmptyState';

const BRAND_COLORS: Record<string, string> = {
  netflix: '#e50914',
  spotify: '#1db954',
  chatgpt: '#10a37f',
  canva: '#00c4cc',
  audible: '#f29100',
  gone: '#4285f4',
  dropbox: '#0061ff',
  onedrive: '#0078d4',
};

function badgeFor(sub: Subscription, now: Date) {
  const inc = detectPriceIncrease(sub);
  if (inc) return <Pill tone="red">↑ {formatPercentDelta(inc.increaseRatio)}</Pill>;
  if (daysSince(sub.lastSeen, now) >= forgottenThresholdFor(sub))
    return <Pill tone="gray">👻 unused</Pill>;
  return null;
}

export function SubscriptionsScreen({
  subscriptions,
  now,
  scanDays = 30,
}: {
  subscriptions: Subscription[];
  now: Date;
  scanDays?: number;
}) {
  if (subscriptions.length === 0) {
    return (
      <EmptyState
        icon="🔁"
        title="No subscriptions found — yet"
        body="As soon as a renewal or receipt lands in your inbox, it'll show up here with its real annual cost."
        action={<ScanningPill days={scanDays} />}
      />
    );
  }

  const monthly = Math.round(totalMonthlyCost(subscriptions));
  const annual = totalAnnualCost(subscriptions);
  const sorted = [...subscriptions].sort((a, b) => annualCost(b) - annualCost(a));
  const unusedCount = subscriptions.filter(
    (s) => daysSince(s.lastSeen, now) >= forgottenThresholdFor(s),
  ).length;

  return (
    <div className="space-y-3.5">
      <Card className="!border-none !bg-gradient-to-br !from-[#10243d] !to-[#133a2c] !text-white">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-[11.5px] text-[#9fb6cf]">Annual subscription cost</div>
            <div className="mt-0.5 text-[28px] font-extrabold tabular">{formatMoney(annual)}</div>
            <div className="text-[11.5px] text-[#9fb6cf]">{formatMoney(monthly)} / month</div>
          </div>
          {unusedCount > 0 && (
            <span className="rounded-full bg-danger/20 px-2.5 py-1 text-[11px] font-bold text-[#ffb3bd]">
              {unusedCount} unused
            </span>
          )}
        </div>
      </Card>

      <div>
        <SectionTitle>Active · sorted by cost</SectionTitle>
        <Card>
          {sorted.map((sub, i) => {
            const isUnused = daysSince(sub.lastSeen, now) >= forgottenThresholdFor(sub);
            return (
              <div
                key={sub.id}
                className={`flex items-center gap-3 border-line ${i > 0 ? 'mt-3 border-t pt-3' : ''} ${
                  isUnused ? 'opacity-60' : ''
                }`}
              >
                <Avatar label={sub.name.slice(0, 1)} color={BRAND_COLORS[sub.id] ?? '#64748b'} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-[14px] font-semibold">
                    {sub.name} {badgeFor(sub, now)}
                  </div>
                  <div className="mt-0.5 text-[11.5px] capitalize text-ink-faint">
                    {sub.cadenceConfidence === 'assumed'
                      ? `${sub.frequency} (assumed)`
                      : sub.frequency}
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <b className="text-[14px] tabular">{formatMoney(sub.amount)}</b>
                  <span className="block text-[10.5px] text-ink-faint tabular">
                    {/* One charge ⇒ cadence is a guess; mark the annualised figure approximate. */}
                    {sub.cadenceConfidence === 'assumed' ? '≈ ' : ''}
                    {formatMoney(annualCost(sub))}/yr
                  </span>
                </div>
              </div>
            );
          })}
        </Card>
      </div>

      <p className="px-2.5 text-center text-[11px] leading-relaxed text-ink-faint">
        Detected from your receipt emails. We never cancel anything automatically.
      </p>
    </div>
  );
}
