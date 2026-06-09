import { analyzeLeaks } from '../domain/money/analyze';
import { formatMoney, formatPercentDelta } from '../domain/money/currency';
import type { Subscription } from '../domain/types';
import { Avatar, Card, Pill, SectionTitle } from '../ui/atoms';
import { EmptyState, ScanningPill } from '../ui/EmptyState';

export function LeaksScreen({
  subscriptions,
  now,
  scanDays = 30,
}: {
  subscriptions: Subscription[];
  now: Date;
  scanDays?: number;
}) {
  const report = analyzeLeaks(subscriptions, now);

  if (subscriptions.length === 0) {
    return (
      <EmptyState
        icon="🚨"
        title="No leaks to chase yet"
        body="Once your subscriptions are detected, we'll flag forgotten services, duplicates, and sneaky price hikes here."
        action={<ScanningPill days={scanDays} />}
      />
    );
  }

  if (report.issueCount === 0) {
    return (
      <EmptyState
        icon="🎉"
        title="No leaks — nicely done"
        body="Nothing forgotten, nothing duplicated, no surprise price hikes. Your subscriptions are tight."
      />
    );
  }

  return (
    <div className="space-y-3.5">
      <Card className="!border-danger/20 !bg-danger-wash text-center">
        <div className="text-[11.5px] font-bold uppercase tracking-[0.08em] text-danger">
          Potential annual savings
        </div>
        <div className="mt-1 text-[32px] font-extrabold text-danger tabular">
          {formatMoney(report.potentialAnnualSavings)}
        </div>
        <div className="text-[12px] text-ink-faint">across {report.issueCount} detected leaks</div>
      </Card>

      {report.forgotten.length > 0 && (
        <div>
          <SectionTitle>👻 Forgotten subscriptions</SectionTitle>
          <div className="space-y-2.5">
            {report.forgotten.map((leak) => (
              <Card key={leak.subscription.id} className="!border-danger/25">
                <div className="flex items-center gap-3">
                  <Avatar size="sm" label={leak.subscription.name.slice(0, 1)} color="#f29100" />
                  <div className="flex-1">
                    <b className="text-[14px]">{leak.subscription.name}</b>
                    <div className="text-[11.5px] text-ink-faint">
                      No activity in {Math.floor(leak.daysSinceLastSeen / 30)} months
                    </div>
                  </div>
                  <Pill tone="red">Unused</Pill>
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-dashed border-line-strong pt-3">
                  <span className="text-[12px] text-ink-faint">
                    {formatMoney(leak.subscription.amount)}/mo
                  </span>
                  <b className="text-danger">Save {formatMoney(leak.annualSaving)}/yr</b>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {report.duplicates.length > 0 && (
        <div>
          <SectionTitle>🔁 Duplicate services</SectionTitle>
          <div className="space-y-2.5">
            {report.duplicates.map((group) => (
              <Card key={group.key} className="!border-warn/30">
                <div className="flex items-center gap-3">
                  <div className="flex-1">
                    <b className="text-[13.5px] capitalize">{group.key.replace('-', ' ')} overlap</b>
                    <div className="text-[11.5px] text-ink-faint">
                      {group.subscriptions.map((s) => s.name).join(' · ')}
                    </div>
                  </div>
                  <b className="text-[#b9740a]">Save {formatMoney(group.annualSaving)}/yr</b>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {report.priceIncreases.length > 0 && (
        <div>
          <SectionTitle>📈 Price increases</SectionTitle>
          <div className="space-y-2.5">
            {report.priceIncreases.map((inc) => (
              <Card key={inc.subscription.id}>
                <div className="flex items-center gap-3">
                  <Avatar size="sm" label={inc.subscription.name.slice(0, 1)} color="#00c4cc" />
                  <div className="flex-1">
                    <b className="text-[14px]">{inc.subscription.name}</b>
                    <div className="text-[11.5px] text-ink-faint">
                      {formatMoney(inc.oldAmount)} → {formatMoney(inc.newAmount)}
                    </div>
                  </div>
                  <Pill tone="red">{formatPercentDelta(inc.increaseRatio)}</Pill>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      <p className="px-2.5 text-center text-[11px] leading-relaxed text-ink-faint">
        Suggestions only. You decide what to keep — we never cancel for you.
      </p>
    </div>
  );
}
