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
import { cheapestModel, findModel } from './domain/llm/providers';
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
    const next = await saveSettings(patch);
    setSettings(next);
    // "Save & re-scan": if an inbox is connected this session, re-run the scan
    // with the new settings (scan window, key) so changes take effect now.
    const connected = connections[0];
    const token = connected ? tokens[connected.provider] : undefined;
    if (connected && token && !next.demoMode) {
      await runInboxScan(connected.provider, token, true, next);
    } else {
      setTab('home');
    }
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

  /**
   * Builds the optional LLM extractor when a valid BYO key is configured.
   * Uses the provider's CHEAPEST model — extraction is high-volume and simple,
   * so we don't burn the user's premium model on it (the Coach uses their pick).
   */
  function buildEnricher(cfg: Settings): Enricher | undefined {
    if (!validateApiKey(cfg.aiProvider, cfg.apiKey).valid) return undefined;
    return createLlmEnricher(createLlmClient(cfg.aiProvider, cfg.apiKey, cheapestModel(cfg.aiProvider)));
  }

  async function runInboxScan(
    provider: EmailProviderId,
    accessToken: string,
    fullScreen: boolean,
    cfg: Settings = settings,
  ) {
    if (fullScreen) setScanning(true);
    else setBusy(provider);
    try {
      const enrich = buildEnricher(cfg);
      const result = await runScan({
        provider,
        accessToken,
        scanDays: cfg.scanDays,
        now: new Date(),
        ...(enrich ? { enrich } : {}),
      });
      const saved = await saveScan(
        {
          income: result.income,
          spend: result.spend,
          subscriptionsSpend: result.subscriptionsSpend,
          currency: result.currency,
          excludedCurrencyCount: result.excludedCurrencyCount,
          reportMonth: result.reportMonth,
          hasIncome: result.hasIncome,
          excludedLargeExpenseCount: result.excludedLargeExpenseCount,
          currencyBreakdown: result.currencyBreakdown,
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

  async function handleRescan(provider: EmailProviderId) {
    setConnError(null);
    let token = tokens[provider];
    // Token lives only in memory; after a panel reload we re-acquire it
    // (silent for Google if already granted, a quick popup for Microsoft).
    if (!token) {
      if (!isProviderConfigured(provider)) {
        setConnError('OAuth client ID not configured for this build.');
        return;
      }
      setBusy(provider);
      try {
        const { accessToken } = await connectEmail(
          provider,
          chromeIdentityDeps(provider, OAUTH_CLIENT_IDS[provider]),
        );
        token = accessToken;
        setTokens((t) => ({ ...t, [provider]: accessToken }));
      } catch (err) {
        setConnError(err instanceof Error ? err.message : 'Could not re-scan');
        return;
      } finally {
        setBusy(null);
      }
    }
    await runInboxScan(provider, token, false);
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
    // Show the model pill only when a valid BYO key is configured (the scan uses
    // it for enrichment); otherwise the scan is fully on-device/deterministic.
    const aiOn = validateApiKey(settings.aiProvider, settings.apiKey).valid;
    const modelLabel = aiOn
      ? (findModel(settings.aiProvider, settings.aiModel)?.label ?? settings.aiModel)
      : undefined;
    return (
      <ScanningScreen
        days={settings.scanDays}
        {...(account ? { account } : {})}
        {...(modelLabel ? { modelLabel } : {})}
      />
    );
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
        {tab === 'home' && (
          <DashboardScreen
            data={data}
            now={now}
            scanDays={settings.scanDays}
            {...(!settings.demoMode && connections[0]
              ? {
                  onRescan: () => void handleRescan(connections[0]!.provider),
                  rescanning: scanning || busy === connections[0].provider,
                  lastScannedAt: scan?.scannedAt ?? null,
                }
              : {})}
          />
        )}
        {tab === 'subs' && (
          <SubscriptionsScreen
            subscriptions={data.subscriptions}
            now={now}
            scanDays={settings.scanDays}
          />
        )}
        {tab === 'leaks' && (
          <LeaksScreen subscriptions={data.subscriptions} now={now} scanDays={settings.scanDays} />
        )}
        {tab === 'coach' && (
          <CoachScreen
            data={data}
            now={now}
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
              onRescan={(p) => void handleRescan(p)}
              canRescan={() => true}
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
