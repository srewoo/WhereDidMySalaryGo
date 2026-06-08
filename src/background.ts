/**
 * MV3 service worker. The side panel must appear ONLY in the tab whose toolbar
 * icon was clicked — not globally across the window's tabs.
 *
 * Chrome's default is a window-global panel, so we:
 *   1. disable it globally, and
 *   2. enable + open it per-tab on click.
 * Switching to a tab where it was never opened shows nothing.
 */
chrome.runtime.onInstalled.addListener(() => {
  void chrome.sidePanel
    .setPanelBehavior({ openPanelOnActionClick: false })
    .catch((err: unknown) => console.error('sidePanel behavior failed', err));
  // Off everywhere by default; we turn it on for specific tabs.
  void chrome.sidePanel
    .setOptions({ enabled: false })
    .catch((err: unknown) => console.error('sidePanel global disable failed', err));
});

chrome.action.onClicked.addListener((tab) => {
  const tabId = tab.id;
  if (tabId === undefined) return;
  void chrome.sidePanel
    .setOptions({ tabId, path: 'index.html', enabled: true })
    .then(() => chrome.sidePanel.open({ tabId }))
    .catch((err: unknown) => console.error('sidePanel open failed', err));
});
