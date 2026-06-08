export type TabId = 'home' | 'subs' | 'leaks' | 'coach' | 'settings';

const TABS: { id: TabId; icon: string; label: string }[] = [
  { id: 'home', icon: '📊', label: 'Home' },
  { id: 'subs', icon: '🔁', label: 'Subs' },
  { id: 'leaks', icon: '🚨', label: 'Leaks' },
  { id: 'coach', icon: '🤖', label: 'Coach' },
  { id: 'settings', icon: '⚙️', label: 'Settings' },
];

export function TabBar({ active, onChange }: { active: TabId; onChange: (tab: TabId) => void }) {
  return (
    <nav
      className="flex shrink-0 border-t border-line bg-white px-1.5 pb-2 pt-2"
      aria-label="Primary"
    >
      {TABS.map((tab) => {
        const isActive = tab.id === active;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChange(tab.id)}
            aria-current={isActive ? 'page' : undefined}
            className={`flex flex-1 flex-col items-center gap-1 rounded-lg px-0.5 py-1.5 text-[10px] font-semibold transition-colors ${
              isActive ? 'text-brand-deep' : 'text-ink-faint'
            }`}
          >
            <span className="text-[17px] leading-none">{tab.icon}</span>
            {tab.label}
          </button>
        );
      })}
    </nav>
  );
}
