// Flow Mobile — chrome overlay injected into every page the webview loads.
// On local (home) pages we return early; the home page has its own chrome.
(function () {
  'use strict';

  // ── Skip on home / local pages ─────────────────────────────────────────────
  const loc = window.location;
  const isLocal =
    loc.hostname === 'tauri.localhost' ||
    loc.hostname === 'localhost' ||
    loc.protocol === 'tauri:' ||
    loc.href === 'about:blank' ||
    loc.href === 'about:newtab';

  if (isLocal) return;

  // ── Wait for Tauri IPC to be ready ─────────────────────────────────────────
  function waitTauri(cb) {
    if (window.__TAURI__) return cb();
    const t = setInterval(() => { if (window.__TAURI__) { clearInterval(t); cb(); } }, 30);
  }

  // ── Normalise URL ──────────────────────────────────────────────────────────
  function normalizeUrl(raw) {
    const s = raw.trim();
    if (/^https?:\/\//i.test(s)) return s;
    if (/^[\w.-]+\.[a-z]{2,}(\/|$)/i.test(s)) return 'https://' + s;
    return 'https://duckduckgo.com/?q=' + encodeURIComponent(s);
  }

  // ── Build the chrome bar ───────────────────────────────────────────────────
  // We prepend styles + bar to <html> using a minimal inline stylesheet so
  // they work regardless of the page's own CSS reset.

  const STYLE = `
#__flow_bar__{
  position:fixed;top:0;left:0;right:0;z-index:2147483647;
  height:52px;display:flex;align-items:center;gap:6px;padding:0 10px;
  background:#18181f;border-bottom:1px solid rgba(255,255,255,.08);
  font-family:system-ui,-apple-system,sans-serif;
  -webkit-user-select:none;user-select:none;
}
.__fcb__{
  width:40px;height:40px;display:flex;align-items:center;justify-content:center;
  border:none;background:none;color:rgba(255,255,255,.65);cursor:pointer;
  border-radius:50%;-webkit-tap-highlight-color:transparent;flex-shrink:0;
  transition:background .1s;
}
.__fcb__:active{background:rgba(255,255,255,.12);}
.__fcb__ svg{width:20px;height:20px;}
#__flow_addr__{
  flex:1;height:34px;background:rgba(255,255,255,.1);border:none;
  border-radius:100px;color:#fff;font-size:13px;
  padding:0 14px;outline:none;min-width:0;
  transition:background .15s;
}
#__flow_addr__:focus{background:rgba(255,255,255,.16);}
#__flow_tab_count__{
  font-size:12px;font-weight:700;color:rgba(255,255,255,.65);
}
/* push page content below the bar */
body{margin-top:52px!important;}
`;

  const styleEl = document.createElement('style');
  styleEl.textContent = STYLE;
  document.head.appendChild(styleEl);

  const bar = document.createElement('div');
  bar.id = '__flow_bar__';
  bar.innerHTML = `
    <button class="__fcb__" id="__fb_back__" title="Back">
      <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.75"
           stroke-linecap="round" stroke-linejoin="round">
        <path d="M12.5 5L7.5 10l5 5"/>
      </svg>
    </button>
    <input id="__flow_addr__" type="url" spellcheck="false" autocomplete="off"/>
    <button class="__fcb__" id="__fb_tabs__" title="Tabs">
      <span id="__flow_tab_count__">·</span>
    </button>
  `;
  document.body ? document.body.prepend(bar) : document.documentElement.appendChild(bar);

  const addrInput   = document.getElementById('__flow_addr__');
  const tabCountEl  = document.getElementById('__flow_tab_count__');
  addrInput.value   = loc.href;

  document.getElementById('__fb_back__').addEventListener('click', () => {
    waitTauri(() => window.__TAURI__.core.invoke('go_back').catch(() => history.back()));
  });

  addrInput.addEventListener('focus', () => addrInput.select());
  addrInput.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    const url = normalizeUrl(addrInput.value);
    addrInput.value = url;
    waitTauri(() => window.__TAURI__.core.invoke('navigate', { url }).catch(() => { location.href = url; }));
  });

  document.getElementById('__fb_tabs__').addEventListener('click', () => showTabSheet());

  // ── Tab sheet ──────────────────────────────────────────────────────────────

  function showTabSheet() {
    if (document.getElementById('__flow_sheet_wrap__')) {
      document.getElementById('__flow_sheet_wrap__').remove();
      return;
    }

    waitTauri(async () => {
      const invoke = window.__TAURI__.core.invoke;
      const tabs = await invoke('get_tabs').catch(() => []);

      const wrap = document.createElement('div');
      wrap.id = '__flow_sheet_wrap__';
      wrap.style.cssText =
        'position:fixed;inset:0;z-index:2147483646;display:flex;flex-direction:column;justify-content:flex-end;';

      const overlay = document.createElement('div');
      overlay.style.cssText = 'position:absolute;inset:0;background:rgba(0,0,0,.5);';
      overlay.addEventListener('click', () => wrap.remove());
      wrap.appendChild(overlay);

      const sheet = document.createElement('div');
      sheet.style.cssText =
        'position:relative;background:#1a1a24;border-radius:20px 20px 0 0;' +
        'border-top:1px solid rgba(255,255,255,.08);padding:12px 16px 40px;' +
        'max-height:75vh;display:flex;flex-direction:column;gap:10px;overflow:hidden;';

      const handle = document.createElement('div');
      handle.style.cssText =
        'width:36px;height:4px;background:rgba(255,255,255,.12);border-radius:2px;align-self:center;';
      sheet.appendChild(handle);

      const heading = document.createElement('div');
      heading.textContent = 'Tabs';
      heading.style.cssText = 'font-size:15px;font-weight:600;color:rgba(255,255,255,.45);padding:2px 0;';
      sheet.appendChild(heading);

      const list = document.createElement('div');
      list.style.cssText = 'flex:1;overflow-y:auto;display:flex;flex-direction:column;gap:6px;';

      tabs.forEach(tab => {
        const row = document.createElement('div');
        row.style.cssText =
          'display:flex;align-items:center;gap:10px;padding:12px 14px;border-radius:12px;' +
          'background:#24242f;cursor:pointer;' +
          (tab.is_active ? 'border:1px solid rgba(108,99,255,.4);' : '');

        const title = document.createElement('span');
        title.textContent = tab.title || tab.url || 'New Tab';
        title.style.cssText = 'flex:1;font-size:14px;color:#e8e8f0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
        row.appendChild(title);

        const closeBtn = document.createElement('button');
        closeBtn.textContent = '×';
        closeBtn.style.cssText =
          'width:28px;height:28px;border:none;background:none;color:rgba(255,255,255,.4);' +
          'font-size:18px;cursor:pointer;border-radius:50%;display:flex;align-items:center;justify-content:center;';
        closeBtn.addEventListener('click', async (e) => {
          e.stopPropagation();
          await invoke('close_tab', { tabId: tab.id }).catch(() => {});
          row.remove();
        });
        row.appendChild(closeBtn);

        row.addEventListener('click', async () => {
          await invoke('switch_tab', { tabId: tab.id }).catch(() => {});
          wrap.remove();
        });

        list.appendChild(row);
      });
      sheet.appendChild(list);

      const newBtn = document.createElement('button');
      newBtn.textContent = '+ New Tab';
      newBtn.style.cssText =
        'width:100%;padding:14px;background:rgba(108,99,255,.2);border:1px solid rgba(108,99,255,.3);' +
        'border-radius:12px;color:#a78bfa;font-size:15px;font-weight:600;cursor:pointer;flex-shrink:0;';
      newBtn.addEventListener('click', async () => {
        await invoke('new_tab', {}).catch(() => {});
        wrap.remove();
      });
      sheet.appendChild(newBtn);

      wrap.appendChild(sheet);
      document.body.appendChild(wrap);
    });
  }

  // ── Report page load & title to Rust ──────────────────────────────────────

  waitTauri(() => {
    const invoke = window.__TAURI__.core.invoke;
    const listen = window.__TAURI__.event.listen;

    invoke('on_page_load', { url: loc.href }).catch(() => {});

    // Report title when DOM is ready
    if (document.readyState !== 'loading') reportTitle();
    else document.addEventListener('DOMContentLoaded', reportTitle, { once: true });

    function reportTitle() {
      if (document.title) invoke('on_title_change', { title: document.title }).catch(() => {});
    }

    // Watch for late title changes (SPAs)
    const titleEl = document.querySelector('title');
    if (titleEl) {
      new MutationObserver(() => {
        invoke('on_title_change', { title: document.title }).catch(() => {});
      }).observe(titleEl, { childList: true, subtree: true, characterData: true });
    }

    // Update address bar on Tauri-driven navigation
    listen('navigation-committed', (ev) => {
      addrInput.value = ev.payload.url;
    }).catch(() => {});

    // Update tab count badge
    invoke('get_tabs').then(tabs => {
      tabCountEl.textContent = tabs.length;
    }).catch(() => {});

    listen('tabs-updated', (ev) => {
      tabCountEl.textContent = ev.payload.length;
    }).catch(() => {});
  });

})();
