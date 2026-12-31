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
  const btnPick = document.getElementById('btn-pick-element');
  const hiddenActions = document.getElementById('hidden-actions');
  const btnUndoHidden = document.getElementById('btn-undo-hidden');
  const btnResetHidden = document.getElementById('btn-reset-hidden');
  const hiddenCountEl = document.getElementById('hidden-count');
  const statusMsg = document.getElementById('status-msg');
  const customCountEl = document.getElementById('custom-count');
  const formAdd = document.getElementById('form-add-domain');
  const inputDomain = document.getElementById('input-domain');
  const btnBlockCurrent = document.getElementById('btn-block-current');
  const ruleError = document.getElementById('rule-error');
  const customListEl = document.getElementById('custom-list');
  const customEmpty = document.getElementById('custom-empty');

  let activeTab = null;
  let currentHost = '';
  let state = {
    globalEnabled: true,
    stripTracking: true,
    whitelistedDomains: [],
    customBlockedDomains: [],
    hiddenSelectorsByDomain: {},
  };

  function switchTab(name) {
    const isHome = name === 'home';
    tabHome.classList.toggle('active', isHome);
    tabRules.classList.toggle('active', !isHome);
    panelHome.classList.toggle('hidden', !isHome);
    panelRules.classList.toggle('hidden', isHome);
  }

  function isHostWhitelisted(host, list) {
    if (!host || !Array.isArray(list)) return false;
    return list.some((raw) => {
      const d = String(raw || '').trim().toLowerCase().replace(/^www\./, '').replace(/\.$/, '');
      return Boolean(d && (host === d || host.endsWith(`.${d}`)));
    });
  }

  function renderUI() {
    const isOn = Boolean(state.globalEnabled);
    const isWhitelisted = isHostWhitelisted(currentHost, state.whitelistedDomains);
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

    if (currentHost) {
      currentHostEl.textContent = currentHost;
      toggleWhitelist.disabled = false;
      toggleWhitelist.checked = isWhitelisted;
      btnPick.disabled = !isOn || isWhitelisted;

      const hiddenList = state.hiddenSelectorsByDomain[currentHost] || [];
      hiddenCountEl.textContent = String(hiddenList.length);
      hiddenActions.classList.toggle('hidden', hiddenList.length === 0);

      const alreadyBlocked = state.customBlockedDomains.includes(currentHost);
      btnBlockCurrent.classList.toggle('hidden', alreadyBlocked || isWhitelisted);
      btnBlockCurrent.textContent = `Chặn nhanh ${currentHost}`;
    } else {
      currentHostEl.textContent = 'Trang hệ thống trình duyệt';
      toggleWhitelist.disabled = true;
      btnPick.disabled = true;
      hiddenActions.classList.add('hidden');
      btnBlockCurrent.classList.add('hidden');
    }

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
      ? 'Đã bật xóa tham số fbclid/utm trên liên kết.'
      : 'Đã tắt xóa tham số theo dõi link.';
  });

  toggleWhitelist.addEventListener('change', async () => {
    if (!currentHost) return;
    const clean = currentHost.trim().toLowerCase().replace(/^www\./, '').replace(/\.$/, '');
    if (toggleWhitelist.checked) {
      if (!state.whitelistedDomains.includes(clean)) {
        state.whitelistedDomains = [clean, ...state.whitelistedDomains].slice(0, 500);
      }
      // Avoid contradictory priority-100 whitelist vs priority-10 block rule.
      state.customBlockedDomains = state.customBlockedDomains.filter((d) => d !== clean);
      await chrome.storage.local.set({
        whitelistedDomains: state.whitelistedDomains,
        customBlockedDomains: state.customBlockedDomains,
      });
    } else {
      state.whitelistedDomains = state.whitelistedDomains.filter((d) => d !== clean);
      await chrome.storage.local.set({ whitelistedDomains: state.whitelistedDomains });
    }
    renderUI();
    statusMsg.textContent = 'Đã cập nhật. Bấm F5 để áp dụng bộ lọc mạng.';
  });

  btnPick.addEventListener('click', async () => {
    if (!activeTab?.id) return;
    try {
      await chrome.tabs.sendMessage(activeTab.id, { type: 'START_PICKER' });
      window.close();
    } catch {
      statusMsg.textContent = 'Hãy bấm F5 tải lại trang trước rồi chọn lại.';
    }
  });

  btnUndoHidden.addEventListener('click', async () => {
    if (!currentHost) return;
    const list = state.hiddenSelectorsByDomain[currentHost];
    if (!Array.isArray(list) || list.length === 0) return;
    list.pop();
    if (list.length === 0) delete state.hiddenSelectorsByDomain[currentHost];
    await chrome.storage.local.set({ hiddenSelectorsByDomain: state.hiddenSelectorsByDomain });
    renderUI();
    statusMsg.textContent = 'Đã hoàn tác phần tử ẩn gần nhất.';
  });

  btnResetHidden.addEventListener('click', async () => {
    if (!currentHost) return;
    delete state.hiddenSelectorsByDomain[currentHost];
    await chrome.storage.local.set({ hiddenSelectorsByDomain: state.hiddenSelectorsByDomain });
    renderUI();
    statusMsg.textContent = 'Đã khôi phục tất cả phần tử đã ẩn.';
  });

  btnBlockCurrent.addEventListener('click', async () => {
    if (!currentHost) return;
    await addCustomDomain(currentHost);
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
          currentHost = new URL(activeTab.url).hostname.toLowerCase().replace(/^www\./, '');
        } catch {
          currentHost = '';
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
