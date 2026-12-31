(() => {
  'use strict';

  const statusBadge = document.getElementById('status-badge');
  const tabHome = document.getElementById('tab-home');
  const tabRules = document.getElementById('tab-rules');
  const panelHome = document.getElementById('panel-home');
  const panelRules = document.getElementById('panel-rules');
  const toggleGlobal = document.getElementById('toggle-global');
  const toggleStrip = document.getElementById('toggle-strip-tracking');
  const currentHostEl = document.getElementById('current-host');
  const toggleWhitelist = document.getElementById('toggle-site-whitelist');
  const whitelistNote = document.getElementById('whitelist-note');
  const btnPick = document.getElementById('btn-pick-element');
  const hiddenActions = document.getElementById('hidden-actions');
  const btnUndoHidden = document.getElementById('btn-undo-hidden');
  const btnResetHidden = document.getElementById('btn-reset-hidden');
  const hiddenCountEl = document.getElementById('hidden-count');
  const hiddenListEl = document.getElementById('hidden-list');
  const statusMsg = document.getElementById('status-msg');
  const customCountEl = document.getElementById('custom-count');
  const formAdd = document.getElementById('form-add-domain');
  const inputDomain = document.getElementById('input-domain');
  const btnBlockCurrent = document.getElementById('btn-block-current');
  const ruleError = document.getElementById('rule-error');
  const customListEl = document.getElementById('custom-list');
  const customEmpty = document.getElementById('custom-empty');
  const whitelistCountEl = document.getElementById('whitelist-count');
  const whitelistListEl = document.getElementById('whitelist-list');
  const whitelistEmpty = document.getElementById('whitelist-empty');

  let activeTab = null;
  let rawHost = '';
  let cleanHost = '';
  let confirmingBlockHost = '';
  let confirmBlockTimer = null;

  let state = {
    globalEnabled: true,
    stripTracking: true,
    whitelistedDomains: [],
    customBlockedDomains: [],
    hiddenSelectorsByDomain: {},
  };

  function sanitizeDomain(input) {
    if (!input || typeof input !== 'string') return '';
    let cleaned = input.trim().toLowerCase();
    cleaned = cleaned.replace(/^https?:\/\//, '');
    cleaned = cleaned.split(/[/?#]/)[0];
    cleaned = cleaned.split(':')[0];
    cleaned = cleaned.replace(/^www\./, '').replace(/\.$/, '').trim();
    if (!cleaned || cleaned.length > 253) return '';
    if (!/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*\.[a-z]{2,}$/.test(cleaned)) {
      return '';
    }
    return cleaned;
  }

  function findMatchingWhitelistDomain(host, list) {
    const clean = sanitizeDomain(host);
    if (!clean || !Array.isArray(list) || list.length === 0) return '';
    for (const raw of list) {
      const d = sanitizeDomain(raw);
      if (d && (clean === d || clean.endsWith(`.${d}`))) {
        return d;
      }
    }
    return '';
  }

  function removeMatchingWhitelistDomains(host, list) {
    const clean = sanitizeDomain(host);
    if (!Array.isArray(list)) return [];
    if (!clean) return list.map(sanitizeDomain).filter(Boolean);
    const out = [];
    for (const raw of list) {
      const d = sanitizeDomain(raw);
      if (!d) continue;
      if (clean === d || clean.endsWith(`.${d}`)) continue;
      if (!out.includes(d)) out.push(d);
    }
    return out;
  }

  function resetBlockConfirm() {
    confirmingBlockHost = '';
    if (confirmBlockTimer) {
      clearTimeout(confirmBlockTimer);
      confirmBlockTimer = null;
    }
  }

  function switchTab(name) {
    const isHome = name === 'home';
    tabHome.classList.toggle('active', isHome);
    tabRules.classList.toggle('active', !isHome);
    panelHome.classList.toggle('hidden', !isHome);
    panelRules.classList.toggle('hidden', isHome);
  }

  function renderHiddenSelectors(storageKey) {
    const hiddenList = (storageKey && state.hiddenSelectorsByDomain[storageKey]) || [];
    hiddenCountEl.textContent = String(hiddenList.length);
    const hasItems = hiddenList.length > 0;
    hiddenActions.classList.toggle('hidden', !hasItems);
    if (!hiddenListEl) return;
    hiddenListEl.classList.toggle('hidden', !hasItems);
    hiddenListEl.replaceChildren();
    if (!hasItems) return;

    const frag = document.createDocumentFragment();
    hiddenList.forEach((sel, idx) => {
      const li = document.createElement('li');
      li.className = 'custom-item';
      const span = document.createElement('span');
      span.className = 'sel-code';
      span.textContent = sel;
      span.title = sel;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'del-btn';
      btn.textContent = '×';
      btn.addEventListener('click', async () => {
        const cur = Array.isArray(state.hiddenSelectorsByDomain[storageKey])
          ? state.hiddenSelectorsByDomain[storageKey]
          : [];
        const next = cur.filter((s, i) => !(i === idx && s === sel));
        if (next.length === 0) delete state.hiddenSelectorsByDomain[storageKey];
        else state.hiddenSelectorsByDomain[storageKey] = next;
        await chrome.storage.local.set({ hiddenSelectorsByDomain: state.hiddenSelectorsByDomain });
        renderUI();
        statusMsg.textContent = 'Đã xóa bộ chọn phần tử.';
      });
      li.append(span, btn);
      frag.appendChild(li);
    });
    hiddenListEl.appendChild(frag);
  }

  function renderUI() {
    const isOn = Boolean(state.globalEnabled);
    const matchedWl = findMatchingWhitelistDomain(cleanHost, state.whitelistedDomains);
    const isWhitelisted = Boolean(matchedWl);
    const storageKey = cleanHost || rawHost;

    toggleGlobal.checked = isOn;
    toggleStrip.checked = Boolean(state.stripTracking);
    toggleStrip.disabled = !isOn;

    statusBadge.classList.remove('badge-on', 'badge-off', 'badge-wl');
    if (!isOn) {
      statusBadge.textContent = 'Đang tạm tắt';
      statusBadge.classList.add('badge-off');
    } else if (isWhitelisted) {
      statusBadge.textContent = 'Đang bỏ qua trang';
      statusBadge.classList.add('badge-wl');
    } else {
      statusBadge.textContent = 'Đang bảo vệ';
      statusBadge.classList.add('badge-on');
    }

    if (rawHost && cleanHost) {
      currentHostEl.textContent = cleanHost;
      toggleWhitelist.disabled = false;
      toggleWhitelist.checked = isWhitelisted;
      if (whitelistNote) {
        whitelistNote.textContent =
          isWhitelisted && matchedWl !== cleanHost
            ? `Đang bỏ qua theo tên miền cha: ${matchedWl}`
            : '';
      }
      btnPick.disabled = !isOn || isWhitelisted;
      renderHiddenSelectors(storageKey);

      const alreadyBlocked = state.customBlockedDomains.includes(cleanHost);
      btnBlockCurrent.classList.toggle('hidden', alreadyBlocked || isWhitelisted);
      if (confirmingBlockHost === cleanHost) {
        btnBlockCurrent.classList.add('danger');
        btnBlockCurrent.textContent = `Xác nhận chặn toàn bộ ${cleanHost}?`;
      } else {
        btnBlockCurrent.classList.remove('danger');
        btnBlockCurrent.textContent = `Chặn nhanh ${cleanHost}`;
      }
    } else if (rawHost && !cleanHost) {
      currentHostEl.textContent = rawHost;
      toggleWhitelist.checked = false;
      toggleWhitelist.disabled = true;
      if (whitelistNote) {
        whitelistNote.textContent = 'Tên miền nội bộ/đặc biệt không hỗ trợ ngoại lệ bộ lọc mạng.';
      }
      btnPick.disabled = !isOn;
      renderHiddenSelectors(storageKey);
      btnBlockCurrent.classList.add('hidden');
    } else {
      currentHostEl.textContent = 'Trang hệ thống trình duyệt';
      toggleWhitelist.checked = false;
      toggleWhitelist.disabled = true;
      if (whitelistNote) whitelistNote.textContent = '';
      btnPick.disabled = true;
      hiddenActions.classList.add('hidden');
      if (hiddenListEl) hiddenListEl.classList.add('hidden');
      btnBlockCurrent.classList.add('hidden');
    }

    const cleanWlList = (Array.isArray(state.whitelistedDomains) ? state.whitelistedDomains : [])
      .map(sanitizeDomain)
      .filter((d, i, arr) => Boolean(d) && arr.indexOf(d) === i);

    customCountEl.textContent = String(state.customBlockedDomains.length);
    customListEl.replaceChildren();
    customEmpty.classList.toggle('hidden', state.customBlockedDomains.length > 0);

    const frag = document.createDocumentFragment();
    for (const domain of state.customBlockedDomains) {
      const li = document.createElement('li');
      li.className = 'custom-item';
      const span = document.createElement('span');
      span.textContent = domain;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'del-btn';
      btn.textContent = '×';
      btn.addEventListener('click', async () => {
        state.customBlockedDomains = state.customBlockedDomains.filter((d) => d !== domain);
        await chrome.storage.local.set({ customBlockedDomains: state.customBlockedDomains });
        renderUI();
      });
      li.append(span, btn);
      frag.appendChild(li);
    }
    customListEl.appendChild(frag);

    if (whitelistCountEl && whitelistListEl && whitelistEmpty) {
      whitelistCountEl.textContent = String(cleanWlList.length);
      whitelistListEl.replaceChildren();
      whitelistEmpty.classList.toggle('hidden', cleanWlList.length > 0);
      const wlFrag = document.createDocumentFragment();
      for (const domain of cleanWlList) {
        const li = document.createElement('li');
        li.className = 'custom-item';
        const span = document.createElement('span');
        span.textContent = domain;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'del-btn';
        btn.textContent = '×';
        btn.addEventListener('click', async () => {
          state.whitelistedDomains = state.whitelistedDomains.filter(
            (d) => sanitizeDomain(d) !== domain
          );
          await chrome.storage.local.set({ whitelistedDomains: state.whitelistedDomains });
          renderUI();
        });
        li.append(span, btn);
        wlFrag.appendChild(li);
      }
      whitelistListEl.appendChild(wlFrag);
    }
  }

  async function addCustomDomain(raw) {
    ruleError.textContent = '';
    try {
      const res = await chrome.runtime.sendMessage({ type: 'ADD_CUSTOM_DOMAIN', domain: raw });
      if (!res || !res.ok) {
        ruleError.textContent = res?.error || 'Không thêm được tên miền.';
        return false;
      }
      state.customBlockedDomains = res.list;
      if (Array.isArray(res.whitelistedDomains)) {
        state.whitelistedDomains = res.whitelistedDomains;
      }
      resetBlockConfirm();
      renderUI();
      return true;
    } catch {
      ruleError.textContent = 'Không kết nối được service worker. Hãy thử lại.';
      return false;
    }
  }

  tabHome.addEventListener('click', () => switchTab('home'));
  tabRules.addEventListener('click', () => switchTab('rules'));

  toggleGlobal.addEventListener('change', async () => {
    state.globalEnabled = toggleGlobal.checked;
    await chrome.storage.local.set({ globalEnabled: state.globalEnabled });
    renderUI();
  });

  toggleStrip.addEventListener('change', async () => {
    state.stripTracking = toggleStrip.checked;
    await chrome.storage.local.set({ stripTracking: state.stripTracking });
    statusMsg.textContent = state.stripTracking
      ? 'Đã bật xóa tham số fbclid/utm trên liên kết GET.'
      : 'Đã tắt xóa tham số theo dõi link.';
  });

  toggleWhitelist.addEventListener('change', async () => {
    if (!cleanHost) return;
    if (toggleWhitelist.checked) {
      if (!state.whitelistedDomains.some((d) => sanitizeDomain(d) === cleanHost)) {
        state.whitelistedDomains = [cleanHost, ...state.whitelistedDomains.map(sanitizeDomain).filter(Boolean)].slice(0, 500);
      }
      state.customBlockedDomains = state.customBlockedDomains.filter((d) => d !== cleanHost);
      await chrome.storage.local.set({
        whitelistedDomains: state.whitelistedDomains,
        customBlockedDomains: state.customBlockedDomains,
      });
      statusMsg.textContent = 'Đã tạm tắt chặn cho trang này. Bấm F5 để áp dụng bộ lọc mạng.';
    } else {
      const matched = findMatchingWhitelistDomain(cleanHost, state.whitelistedDomains);
      state.whitelistedDomains = removeMatchingWhitelistDomains(cleanHost, state.whitelistedDomains);
      await chrome.storage.local.set({ whitelistedDomains: state.whitelistedDomains });
      statusMsg.textContent =
        matched && matched !== cleanHost
          ? `Đã gỡ ${matched} khỏi danh sách bỏ qua. Bấm F5 để áp dụng.`
          : 'Đã bật chặn lại trên trang này. Bấm F5 để áp dụng.';
    }
    renderUI();
  });

  btnPick.addEventListener('click', async () => {
    if (!activeTab?.id) return;
    try {
      const res = await chrome.tabs.sendMessage(activeTab.id, { type: 'START_PICKER' });
      if (res?.ok) window.close();
      else statusMsg.textContent = res?.error || 'Không thể bật bộ chọn lúc này.';
    } catch {
      statusMsg.textContent = 'Hãy bấm F5 tải lại trang trước rồi chọn lại.';
    }
  });

  btnUndoHidden.addEventListener('click', async () => {
    const storageKey = cleanHost || rawHost;
    if (!storageKey) return;
    const list = state.hiddenSelectorsByDomain[storageKey];
    if (!Array.isArray(list) || list.length === 0) return;
    list.pop();
    if (list.length === 0) delete state.hiddenSelectorsByDomain[storageKey];
    await chrome.storage.local.set({ hiddenSelectorsByDomain: state.hiddenSelectorsByDomain });
    renderUI();
    statusMsg.textContent = 'Đã hoàn tác phần tử ẩn gần nhất.';
  });

  btnResetHidden.addEventListener('click', async () => {
    const storageKey = cleanHost || rawHost;
    if (!storageKey) return;
    delete state.hiddenSelectorsByDomain[storageKey];
    await chrome.storage.local.set({ hiddenSelectorsByDomain: state.hiddenSelectorsByDomain });
    renderUI();
    statusMsg.textContent = 'Đã khôi phục tất cả phần tử đã ẩn.';
  });

  btnBlockCurrent.addEventListener('click', async () => {
    if (!cleanHost) return;
    if (confirmingBlockHost !== cleanHost) {
      resetBlockConfirm();
      confirmingBlockHost = cleanHost;
      renderUI();
      confirmBlockTimer = setTimeout(() => {
        resetBlockConfirm();
        renderUI();
      }, 4000);
      return;
    }
    await addCustomDomain(cleanHost);
  });

  formAdd.addEventListener('submit', async (e) => {
    e.preventDefault();
    const ok = await addCustomDomain(inputDomain.value);
    if (ok) inputDomain.value = '';
  });

  chrome.storage?.onChanged?.addListener((changes, areaName) => {
    if (areaName !== 'local') return;
    let changed = false;
    for (const k of Object.keys(state)) {
      if (changes[k]) {
        state[k] = changes[k].newValue;
        changed = true;
      }
    }
    if (changed) renderUI();
  });

  (async () => {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      activeTab = tab || null;
      if (activeTab?.url && /^https?:/.test(activeTab.url)) {
        try {
          rawHost = new URL(activeTab.url).hostname.toLowerCase().replace(/^www\./, '').replace(/\.$/, '');
          cleanHost = sanitizeDomain(rawHost);
        } catch {
          rawHost = '';
          cleanHost = '';
        }
      }
      const res = await chrome.storage.local.get(state);
      state = { ...state, ...res };
      renderUI();
    } catch {
      statusMsg.textContent = 'Không đọc được trạng thái tiện ích.';
    }
  })();
})();
