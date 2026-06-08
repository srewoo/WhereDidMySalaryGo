const STEPS = [
  'Finding receipts & invoices',
  'Detecting merchants & amounts',
  'Categorising your spend',
  'Spotting recurring subscriptions',
  'Hunting for money leaks',
  'Building your dashboard',
];

/** Shown while the 6-agent pipeline runs over the freshly-connected inbox. */
export function ScanningScreen({ account }: { account?: string }) {
  return (
    <div className="flex h-full flex-col items-center justify-center bg-white px-8 text-center">
      <div className="relative grid h-20 w-20 place-items-center">
        <div className="absolute inset-0 animate-spin rounded-full border-4 border-line border-t-brand" />
        <span className="text-[28px]">💸</span>
      </div>
      <h2 className="mt-6 text-[18px] font-extrabold">Scanning your inbox…</h2>
      <p className="mt-1.5 text-[13px] text-ink-soft">
        Reading the last 366 days{account ? ` of ${account}` : ''} — read-only, on your device.
      </p>
      <ul className="mt-6 w-full max-w-[260px] space-y-2.5 text-left">
        {STEPS.map((step, i) => (
          <li key={step} className="flex items-center gap-2.5 text-[12.5px] text-ink-soft">
            <span
              className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-brand"
              style={{ animationDelay: `${i * 150}ms` }}
            />
            {step}
          </li>
        ))}
      </ul>
    </div>
  );
}
