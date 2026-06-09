import type { ReactNode } from 'react';

/** Friendly placeholder shown when a screen has no data yet (post-connect, pre-scan). */
export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon: string;
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <div className="grid h-16 w-16 place-items-center rounded-2xl bg-brand-wash text-[30px]">
        {icon}
      </div>
      <h3 className="mt-4 text-[16px] font-bold text-ink">{title}</h3>
      <p className="mt-1.5 max-w-[260px] text-[13px] leading-relaxed text-ink-soft">{body}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/** Progress affordance for pre-scan empty states, so they don't read as dead ends. */
export function ScanningPill({ days = 30 }: { days?: number }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full bg-line px-3.5 py-2 text-[12px] font-medium text-ink-soft">
      <span className="h-2 w-2 animate-pulse rounded-full bg-brand" />
      Scanning the last {days} days…
    </span>
  );
}
