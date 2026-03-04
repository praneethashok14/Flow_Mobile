// Home-page JS — runs only when the main webview is showing index.html.
// External pages use init.js (injected initialization script) instead.

const { invoke } = window.__TAURI__.core;
const { listen }  = window.__TAURI__.event;

// ── DOM refs ──────────────────────────────────────────────────────────────────

const addrBar     = document.getElementById('addr-bar');
const backBtn     = document.getElementById('back-btn');
const tabsBtn     = document.getElementById('tabs-btn');
const tabCount    = document.getElementById('tab-count');
const searchBar   = document.getElementById('search-bar');
const tabSheet    = document.getElementById('tab-sheet');
const sheetOverlay = document.getElementById('sheet-overlay');
const tabList     = document.getElementById('tab-list');
const newTabBtn   = document.getElementById('new-tab-btn');

// Quick-link clicks navigate in current tab instead of opening new window.
document.querySelectorAll('.quick-link').forEach(link => {
  link.addEventListener('click', async (e) => {
    e.preventDefault();
    const url = link.href;
    try { await invoke('navigate', { url }); }
    catch { location.href = url; }
  });
});

// ── URL normalisation ─────────────────────────────────────────────────────────

function normalizeUrl(raw) {
  const s = raw.trim();
  if (/^https?:\/\//i.test(s)) return s;
  if (/^[\w.-]+\.[a-z]{2,}(\/|$)/i.test(s)) return 'https://' + s;
  return 'https://duckduckgo.com/?q=' + encodeURIComponent(s);
}

// ── Address bar ───────────────────────────────────────────────────────────────

addrBar.addEventListener('focus', () => addrBar.select());
addrBar.addEventListener('keydown', async (e) => {
  if (e.key !== 'Enter') return;
  const url = normalizeUrl(addrBar.value);
  addrBar.value = url;
  try { await invoke('navigate', { url }); }
  catch (err) { console.error(err); }
});

// ── Search bar (home page big search input) ───────────────────────────────────

searchBar.addEventListener('keydown', async (e) => {
  if (e.key !== 'Enter') return;
  const url = normalizeUrl(searchBar.value);
  try { await invoke('navigate', { url }); }
  catch { location.href = url; }
});

// ── Navigation buttons ────────────────────────────────────────────────────────

backBtn.addEventListener('click', () => invoke('go_back').catch(console.error));

// ── Tab sheet ─────────────────────────────────────────────────────────────────

function openSheet() {
  tabSheet.classList.remove('hidden');
  sheetOverlay.classList.remove('hidden');
  renderTabList();
}

function closeSheet() {
  tabSheet.classList.add('hidden');
  sheetOverlay.classList.add('hidden');
}

tabsBtn.addEventListener('click', openSheet);
sheetOverlay.addEventListener('click', closeSheet);

async function renderTabList() {
  const tabs = await invoke('get_tabs');
  tabList.innerHTML = '';
  tabs.forEach(tab => {
    const row = document.createElement('div');
    row.className = 'tab-row' + (tab.is_active ? ' active' : '');

    const title = document.createElement('span');
    title.className = 'tab-row-title';
    title.textContent = tab.title || tab.url || 'New Tab';
    row.appendChild(title);

    const closeBtn = document.createElement('button');
    closeBtn.className = 'tab-row-close';
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const updated = await invoke('close_tab', { tabId: tab.id });
      updateTabCount(updated);
      row.remove();
    });
    row.appendChild(closeBtn);

    row.addEventListener('click', async () => {
      const updated = await invoke('switch_tab', { tabId: tab.id });
      updateTabCount(updated);
      closeSheet();
    });

    tabList.appendChild(row);
  });
}

newTabBtn.addEventListener('click', async () => {
  const updated = await invoke('new_tab', {});
  updateTabCount(updated);
  closeSheet();
});

// ── Tab count badge ───────────────────────────────────────────────────────────

function updateTabCount(tabs) {
  tabCount.textContent = tabs.length;
}

// ── Backend events ────────────────────────────────────────────────────────────

listen('tabs-updated', (event) => {
  updateTabCount(event.payload);
});

listen('tab-title-changed', (event) => {
  const { tab_id, title } = event.payload;
  // Update any open sheet row if visible
  if (!tabSheet.classList.contains('hidden')) {
    renderTabList();
  }
  const _ = { tab_id, title }; // suppress lint
});

// ── Boot ──────────────────────────────────────────────────────────────────────

(async () => {
  const tabs = await invoke('get_tabs').catch(() => []);
  if (tabs.length === 0) {
    // First launch — create the initial tab (we're already on the home page)
    const updated = await invoke('new_tab', {}).catch(() => []);
    updateTabCount(updated);
  } else {
    updateTabCount(tabs);
  }
})();
