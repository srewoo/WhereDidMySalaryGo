import type { ReactNode } from 'react';

type PillTone = 'green' | 'red' | 'warn' | 'violet' | 'blue' | 'gray';

const PILL_TONES: Record<PillTone, string> = {
  green: 'text-brand-deep bg-brand-wash',
  red: 'text-danger bg-danger-wash',
  warn: 'text-[#b9740a] bg-warn-wash',
  violet: 'text-violet bg-violet-wash',
  blue: 'text-brandblue bg-brandblue-wash',
  gray: 'text-ink-soft bg-line',
};

export function Pill({ tone = 'gray', children }: { tone?: PillTone; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${PILL_TONES[tone]}`}
    >
      {children}
    </span>
  );
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={`rounded-xl border border-line bg-white p-4 shadow-[0_4px_16px_-6px_rgba(13,22,45,0.18)] ${className}`}
    >
      {children}
    </div>
  );
}

export function Avatar({
  label,
  color,
  size = 'md',
}: {
  label: string;
  color: string;
  size?: 'sm' | 'md';
}) {
  const dim = size === 'sm' ? 'h-[34px] w-[34px] text-[13px]' : 'h-10 w-10 text-[15px]';
  return (
    <div
      className={`grid shrink-0 place-items-center rounded-[11px] font-extrabold text-white ${dim}`}
      style={{ background: color }}
    >
      {label}
    </div>
  );
}

export function Bar({ pct, color }: { pct: number; color: string }) {
  const clamped = Math.max(0, Math.min(100, pct));
  return (
    <div className="h-2 overflow-hidden rounded-full bg-line">
      <i
        className="block h-full rounded-full"
        style={{ width: `${clamped}%`, background: color }}
      />
    </div>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <h2 className="mb-3 text-[12px] font-bold uppercase tracking-[0.1em] text-ink-faint">
      {children}
    </h2>
  );
}
