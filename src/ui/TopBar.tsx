export function TopBar({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <header className="flex shrink-0 items-center gap-2.5 border-b border-line bg-white px-4 py-3">
      <div className="grid h-[30px] w-[30px] shrink-0 place-items-center rounded-[9px] bg-gradient-to-br from-brand to-brand-deep text-[15px] font-extrabold text-white shadow-[0_6px_14px_-4px_rgba(15,163,107,0.6)]">
        💸
      </div>
      <div className="min-w-0">
        <div className="truncate text-[13.5px] font-bold leading-tight">{title}</div>
        <div className="truncate text-[10.5px] font-medium text-ink-faint">{subtitle}</div>
      </div>
    </header>
  );
}
