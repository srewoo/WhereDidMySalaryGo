import { useEffect, useState } from 'react';
import { TopBar } from './ui/TopBar';
import { TabBar, type TabId } from './ui/TabBar';
import { Footer } from './ui/Footer';
import { ConnectAccounts } from './ui/ConnectAccounts';
import { WelcomeScreen } from './screens/WelcomeScreen';
import { ScanningScreen } from './screens/ScanningScreen';
import { DashboardScreen } from './screens/DashboardScreen';
import { SubscriptionsScreen } from './screens/SubscriptionsScreen';
import { LeaksScreen } from './screens/LeaksScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { CoachScreen } from './screens/CoachScreen';
import { DEFAULT_SETTINGS, loadSettings, saveSettings, type Settings } from './storage/settings';
import {
  loadConnections,
  removeConnection,
  saveConnection,
  type EmailConnection,
} from './storage/connections';
import { loadScan, saveScan, scanToAppData, type StoredScan } from './storage/scanStore';
import type { EmailProviderId } from './domain/auth/providers';
import { OAUTH_CLIENT_IDS, isProviderConfigured } from './config/oauth';
import { chromeIdentityDeps, connectEmail } from './integrations/identity';
import { runScan } from './services/scanService';
import { createLlmClient } from './domain/llm/client';
import { validateApiKey } from './domain/llm/validateKey';
import { createLlmEnricher, type Enricher } from './domain/agents/enrichAgent';
import { DEMO_DATA, EMPTY_DATA, hasFinancialData } from './data/appData';
import { DEMO_NOW } from './data/mock';

const HEADINGS: Record<TabId, { title: string; subtitle: string }> = {
  home: { title: 'This month', subtitle: 'Where did my salary go!' },
  subs: { title: 'Subscriptions', subtitle: 'Recurring payments' },
  leaks: { title: 'Money Leaks', subtitle: 'Forgotten · duplicate · price hikes' },
  coach: { title: 'AI Coach', subtitle: 'Powered by your inbox' },
  settings: { title: 'AI & Privacy', subtitle: 'Keys, inboxes & scan window' },
};

export function App() {
  const [tab, setTab] = useState<TabId>('home');
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [connections, setConnections] = useState<EmailConnection[]>([]);
  const [scan, setScan] = useState<StoredScan | null>(null);
  const [busy, setBusy] = useState<EmailProviderId | null>(null);
  const [scanning, setScanning] = useState(false);
  const [connError, setConnError] = useState<string | null>(null);
  // Access tokens are kept in memory only (never persisted) to allow re-scans
  // within the session.
  const [tokens, setTokens] = useState<Partial<Record<EmailProviderId, string>>>({});

  useEffect(() => {
    void loadSettings().then(setSettings);
    void loadConnections().then(setConnections);
    void loadScan().then(setScan);
  }, []);

  const onboarded = settings.demoMode || connections.length > 0;
  const data = settings.demoMode ? DEMO_DATA : scan ? scanToAppData(scan) : EMPTY_DATA;
  const now = settings.demoMode ? DEMO_NOW : new Date();
  const dataReady = hasFinancialData(data);

  async function handleSave(patch: Partial<Settings>) {
    setSettings(await saveSettings(patch));
    setTab('home');
  }

  async function handleConnect(provider: EmailProviderId) {
    setConnError(null);
    if (!isProviderConfigured(provider)) {
      setConnError('OAuth client ID not configured for this build.');
      return;
    }
    setBusy(provider);
    try {
      const { connection, accessToken } = await connectEmail(
        provider,
        chromeIdentityDeps(provider, OAUTH_CLIENT_IDS[provider]),
      );
      setConnections(await saveConnection(connection));
      setTokens((t) => ({ ...t, [provider]: accessToken }));
      await runInboxScan(provider, accessToken, true);
    } catch (err) {
      setConnError(err instanceof Error ? err.message : 'Could not connect');
    } finally {
      setBusy(null);
    }
  }

  /** Builds the optional LLM enricher when a valid BYO key is configured. */
  function buildEnricher(): Enricher | undefined {
    if (!validateApiKey(settings.aiProvider, settings.apiKey).valid) return undefined;
    return createLlmEnricher(
      createLlmClient(settings.aiProvider, settings.apiKey, settings.aiModel),
    );
  }

  async function runInboxScan(provider: EmailProviderId, accessToken: string, fullScreen: boolean) {
    if (fullScreen) setScanning(true);
    else setBusy(provider);
    try {
      const enrich = buildEnricher();
      const result = await runScan({
        provider,
        accessToken,
        scanDays: settings.scanDays,
        now: new Date(),
        ...(enrich ? { enrich } : {}),
      });
      const saved = await saveScan(
        {
          income: result.income,
          spend: result.spend,
          subscriptions: result.subscriptions,
          categories: result.categories,
          truncated: result.truncated,
        },
        new Date().toISOString().slice(0, 10),
      );
      setScan(saved);
      if (fullScreen) setTab('home');
    } catch (err) {
      setConnError(err instanceof Error ? err.message : 'Scan failed');
    } finally {
      setScanning(false);
      setBusy(null);
    }
  }

  function handleRescan(provider: EmailProviderId) {
    const token = tokens[provider];
    if (token) void runInboxScan(provider, token, false);
  }

  async function handleDisconnect(provider: EmailProviderId) {
    setConnections(await removeConnection(provider));
  }

  if (!onboarded) {
    return (
      <WelcomeScreen
        configured={isProviderConfigured}
        busy={busy}
        error={connError}
        onConnect={(p) => void handleConnect(p)}
        onExploreDemo={() => void handleSave({ demoMode: true })}
      />
    );
  }

  if (scanning) {
    const account = connections[0]?.email;
    return <ScanningScreen {...(account ? { account } : {})} />;
  }

  const heading = HEADINGS[tab];

  return (
    <div className="flex h-full flex-col bg-white">
      <TopBar title={heading.title} subtitle={heading.subtitle} />
      {settings.demoMode && (
        <div className="flex items-center gap-2 border-b border-warn/30 bg-warn-wash px-4 py-1.5 text-[11.5px] text-[#7a4d00]">
          <span>🧪 Sample data</span>
          <button
            type="button"
            onClick={() => void handleSave({ demoMode: false })}
            className="ml-auto font-semibold underline-offset-2 hover:underline"
          >
            Exit demo
          </button>
        </div>
      )}
      <main className="no-scrollbar flex-1 overflow-y-auto px-4 py-4">
        {tab === 'home' && <DashboardScreen data={data} now={now} />}
        {tab === 'subs' && <SubscriptionsScreen subscriptions={data.subscriptions} now={now} />}
        {tab === 'leaks' && <LeaksScreen subscriptions={data.subscriptions} now={now} />}
        {tab === 'coach' && (
          <CoachScreen
            provider={settings.aiProvider}
            model={settings.aiModel}
            apiKey={settings.apiKey}
            hasData={dataReady}
            onOpenSettings={() => setTab('settings')}
          />
        )}
        {tab === 'settings' && (
          <div className="space-y-5">
            <ConnectAccounts
              connections={connections}
              configured={isProviderConfigured}
              busy={busy}
              error={connError}
              onConnect={(p) => void handleConnect(p)}
              onDisconnect={(p) => void handleDisconnect(p)}
              onRescan={(p) => handleRescan(p)}
              canRescan={(p) => Boolean(tokens[p])}
              lastScanned={scan?.scannedAt ?? null}
              truncated={scan?.truncated ?? false}
            />
            <SettingsScreen settings={settings} onSave={(patch) => void handleSave(patch)} />
          </div>
        )}
      </main>
      <TabBar active={tab} onChange={setTab} />
      <Footer />
    </div>
  );
}
