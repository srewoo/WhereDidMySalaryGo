import { useEffect, useState } from 'react';
import { TopBar } from '../ui/TopBar';
import { Pill } from '../ui/atoms';

interface Step {
  readonly title: string;
  readonly subtitle: string;
}

/** The 6-agent pipeline, surfaced as user-facing steps (no fabricated counts). */
const STEPS: readonly Step[] = [
  { title: 'Finding receipts & invoices', subtitle: 'Receipts, renewals, salary credits' },
  { title: 'Detecting merchants & amounts', subtitle: 'Merchant · amount · currency · date' },
  { title: 'Categorising your spend', subtitle: 'Food, bills, EMIs, shopping…' },
  { title: 'Spotting recurring subscriptions', subtitle: 'Monthly · quarterly · yearly' },
  { title: 'Hunting for money leaks', subtitle: 'Forgotten, duplicate, price hikes' },
  { title: 'Building your dashboard', subtitle: 'Where your salary went' },
];

const RADIUS = 58;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS; // ≈ 364

/**
 * Shown while the 6-agent pipeline runs over the freshly-connected inbox.
 * The scan is a single async call with no progress events, so the ring and step
 * states animate on a timer — a UI affordance, never fabricated financial data.
 */
export function ScanningScreen({
  account,
  days = 30,
  modelLabel,
}: {
  account?: string;
  days?: number;
  modelLabel?: string;
}) {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 700);
    return () => clearInterval(id);
  }, []);

  // Advance one step roughly every ~1.4s; ease the ring toward ~92% and hold
  // there until the real scan completes and unmounts this screen.
  const activeStep = Math.min(tick >> 1, STEPS.length - 1);
  const pct = Math.min(92, Math.round(((activeStep + 0.5) / STEPS.length) * 100));
  const dashOffset = CIRCUMFERENCE * (1 - pct / 100);

  return (
    <div className="flex h-full flex-col bg-white">
      <TopBar
        title="Setting things up"
        subtitle={account ? `Connected · ${account}` : 'Connecting your inbox…'}
      />
      <div className="no-scrollbar flex-1 overflow-y-auto px-6 py-6">
        <div className="flex flex-col items-center">
          <div className="relative grid h-[132px] w-[132px] place-items-center">
            <svg width="132" height="132" viewBox="0 0 132 132" className="-rotate-90">
              <circle cx="66" cy="66" r={RADIUS} fill="none" stroke="#eef1f6" strokeWidth="11" />
              <circle
                cx="66"
                cy="66"
                r={RADIUS}
                fill="none"
                stroke="#16c784"
                strokeWidth="11"
                strokeLinecap="round"
                strokeDasharray={CIRCUMFERENCE}
                strokeDashoffset={dashOffset}
                className="transition-[stroke-dashoffset] duration-700 ease-out"
              />
            </svg>
            <div className="absolute text-[26px] font-extrabold tabular">
              {pct}
              <span className="text-[15px]">%</span>
            </div>
          </div>

          <p className="mt-4 text-center text-[13px] text-ink-soft">
            Analyzing your inbox for receipts &amp; renewals…
          </p>
          <div className="mt-2.5 flex justify-center gap-2">
            <Pill tone="gray">📅 Last {days} days</Pill>
            {modelLabel ? <Pill tone="violet">🤖 {modelLabel}</Pill> : <Pill tone="green">⚡ On-device</Pill>}
          </div>
        </div>

        <div className="my-5 h-px bg-line" />

        <ul className="space-y-1">
          {STEPS.map((step, i) => {
            const state = i < activeStep ? 'done' : i === activeStep ? 'active' : 'todo';
            return (
              <li key={step.title} className="flex items-center gap-3 py-1.5">
                <span
                  className={`grid h-[30px] w-[30px] shrink-0 place-items-center rounded-[9px] text-[13px] font-bold ${
                    state === 'done'
                      ? 'bg-brand-wash text-brand-deep'
                      : state === 'active'
                        ? 'bg-brandblue-wash text-brandblue'
                        : 'bg-line text-ink-faint'
                  }`}
                >
                  {state === 'done' ? (
                    '✓'
                  ) : state === 'active' ? (
                    <span className="inline-block animate-spin">◌</span>
                  ) : (
                    i + 1
                  )}
                </span>
                <div className="min-w-0">
                  <div
                    className={`text-[13.5px] font-semibold ${state === 'todo' ? 'text-ink-faint' : ''}`}
                  >
                    {step.title}
                  </div>
                  <div className="text-[11.5px] text-ink-faint">{step.subtitle}</div>
                </div>
              </li>
            );
          })}
        </ul>

        <p className="mt-5 px-2 text-center text-[11px] leading-relaxed text-ink-faint">
          This runs securely on your device. Keep the panel open while we read your inbox — your
          dashboard appears here the moment it&apos;s ready.
        </p>
      </div>
    </div>
  );
}
