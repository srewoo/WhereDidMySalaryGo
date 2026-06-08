/** Slim footer bar with Help / Privacy links (open the bundled HTML pages). */
export function Footer({ version = '1.0' }: { version?: string }) {
  return (
    <footer className="flex shrink-0 items-center justify-center gap-3 border-t border-line bg-white px-4 py-2 text-[11px] text-ink-faint">
      <a
        href="help.html"
        target="_blank"
        rel="noreferrer"
        className="font-semibold transition-colors hover:text-ink"
      >
        Help
      </a>
      <span aria-hidden="true">·</span>
      <a
        href="privacy-policy.html"
        target="_blank"
        rel="noreferrer"
        className="font-semibold transition-colors hover:text-ink"
      >
        Privacy
      </a>
      <span aria-hidden="true">·</span>
      <span>v{version}</span>
    </footer>
  );
}
