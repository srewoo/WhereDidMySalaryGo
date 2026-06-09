/**
 * MV3 service worker.
 *
 * The panel must not auto-open on every tab, but it must still open when the
 * user clicks the toolbar icon. `sidePanel.open()` may ONLY be called directly
 * inside the user-gesture handler — never after an awaited promise — so we call
 * it synchronously here.
 */
chrome.runtime.onInstalled.addListener(() => {
  // Don't pop the panel open on every action click across tabs.
  void chrome.sidePanel
    .setPanelBehavior({ openPanelOnActionClick: false })
    .catch((err: unknown) => console.error('sidePanel behavior failed', err));
});

chrome.action.onClicked.addListener((tab) => {
  const tabId = tab.id;
  if (tabId === undefined) return;
  // Open synchronously within the gesture; do not await anything first.
  chrome.sidePanel
    .open({ tabId })
    .catch((err: unknown) => console.error('sidePanel open failed', err));
});
