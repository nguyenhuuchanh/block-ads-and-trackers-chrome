(() => {
  'use strict';

  const SECONDS_PER_AD = 12;

  const statusBadge = document.getElementById('status-badge');
  const tabsNav = document.getElementById('tabs-nav');
  const tabHome = document.getElementById('tab-home');
  const tabRules = document.getElementById('tab-rules');
  const panelHome = document.getElementById('panel-home');
  const panelRules = document.getElementById('panel-rules');
  const btnPowerHero = document.getElementById('btn-power-hero');
  const powerCaption = document.getElementById('power-caption');
  const toggleYoutube = document.getElementById('toggle-youtube');
  const toggleStrip = document.getElementById('toggle-strip-tracking');
  const ytSkippedCountEl = document.getElementById('yt-skipped-count');
  const ytTimeSavedEl = document.getElementById('yt-time-saved');
  const btnResetYtCount = document.getElementById('btn-reset-yt-count');
  const currentHostEl = document.getElementById('current-host');
  const toggleWhitelist = document.getElementById('toggle-site-whitelist');
  const whitelistNote = document.getElementById('whitelist-note');
  const btnZap = document.getElementById('btn-zap-element');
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

  const DEFAULT_STATE = {
    globalEnabled: true,
    youtubeAdShield: true,
    ytAdsSkipped: 0,
    stripTracking: true,
    whitelistedDomains: [],
    customBlockedDomains: [],
    hiddenSelectorsByDomain: {},
  };

  function getDefaultValue(key) {
    const val = DEFAULT_STATE[key];
    if (Array.isArray(val)) return [];
    if (val && typeof val === 'object') return {};
    return val;
  }

  async function saveStorage(patch) {
    try {
      await chrome.storage.local.set(patch);
      return true;
    } catch {
      statusMsg.textContent = 'Không lưu được cài đặt. Hãy thử lại.';
      return false;
    }
  }

  let state = {
    ...DEFAULT_STATE,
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
    if (!/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*\.(?:xn--[a-z0-9-]+|[a-z]{2,})$/.test(cleaned)) {
      return '';
    }
    return cleaned;
  }

  function formatTimeSaved(adCount) {
    const totalSec = Math.max(0, Math.round((Number(adCount) || 0) * SECONDS_PER_AD));
    if (totalSec < 60) return `${totalSec} giây`;
    if (totalSec < 3600) {
      const mins = Math.floor(totalSec / 60);
      const remSec = totalSec % 60;
      return remSec === 0 ? `${mins} phút` : `${mins} phút ${remSec} giây`;
    }
    const hrs = Math.floor(totalSec / 3600);
    const remMin = Math.floor((totalSec % 3600) / 60);
    return remMin === 0 ? `${hrs} giờ` : `${hrs} giờ ${remMin} phút`;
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
    if (tabsNav) tabsNav.dataset.active = isHome ? 'home' : 'rules';
    tabHome.classList.toggle('active', isHome);
    tabRules.classList.toggle('active', !isHome);
    tabHome.setAttribute('aria-selected', String(isHome));
    tabRules.setAttribute('aria-selected', String(!isHome));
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
      btn.title = 'Xóa bộ chọn này';
      btn.setAttribute('aria-label', `Xóa bộ chọn ${sel}`);
      btn.addEventListener('click', async () => {
        const cur = Array.isArray(state.hiddenSelectorsByDomain[storageKey])
          ? state.hiddenSelectorsByDomain[storageKey]
          : [];
        const next = cur.filter((s, i) => !(i === idx && s === sel));
        const prevList = state.hiddenSelectorsByDomain[storageKey];
        if (next.length === 0) delete state.hiddenSelectorsByDomain[storageKey];
        else state.hiddenSelectorsByDomain[storageKey] = next;
        if (await saveStorage({ hiddenSelectorsByDomain: state.hiddenSelectorsByDomain })) {
          statusMsg.textContent = 'Đã xóa bộ chọn phần tử.';
        } else if (prevList !== undefined) {
          state.hiddenSelectorsByDomain[storageKey] = prevList;
        }
        renderUI();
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

    if (btnPowerHero) {
      btnPowerHero.setAttribute('aria-pressed', String(isOn));
      btnPowerHero.classList.remove('state-on', 'state-wl', 'state-off');
      if (!isOn) {
        btnPowerHero.classList.add('state-off');
        if (powerCaption) powerCaption.textContent = 'Đang tạm tắt · Bấm để bật';
      } else if (isWhitelisted) {
        btnPowerHero.classList.add('state-wl');
        if (powerCaption) powerCaption.textContent = 'Đang bỏ qua trang này';
      } else {
        btnPowerHero.classList.add('state-on');
        if (powerCaption) powerCaption.textContent = 'Đang bảo vệ · Bấm để tạm tắt';
      }
    }

    if (toggleYoutube) {
      toggleYoutube.checked = Boolean(state.youtubeAdShield);
      toggleYoutube.disabled = !isOn;
    }
    toggleStrip.checked = Boolean(state.stripTracking);
    toggleStrip.disabled = !isOn;

    const skipped = Math.max(0, Number(state.ytAdsSkipped) || 0);
    if (ytSkippedCountEl) ytSkippedCountEl.textContent = String(skipped);
    if (ytTimeSavedEl) ytTimeSavedEl.textContent = formatTimeSaved(skipped);
    if (btnResetYtCount) btnResetYtCount.classList.toggle('hidden', skipped === 0);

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
      if (btnZap) btnZap.disabled = !isOn || isWhitelisted;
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
      if (btnZap) btnZap.disabled = !isOn;
      btnPick.disabled = !isOn;
      renderHiddenSelectors(storageKey);
      btnBlockCurrent.classList.add('hidden');
    } else {
      currentHostEl.textContent = 'Trang hệ thống trình duyệt';
      toggleWhitelist.checked = false;
      toggleWhitelist.disabled = true;
      if (whitelistNote) whitelistNote.textContent = '';
      if (btnZap) btnZap.disabled = true;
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
      btn.title = `Bỏ chặn ${domain}`;
      btn.setAttribute('aria-label', `Bỏ chặn ${domain}`);
      btn.addEventListener('click', async () => {
        const prev = state.customBlockedDomains;
        state.customBlockedDomains = prev.filter((d) => d !== domain);
        if (!(await saveStorage({ customBlockedDomains: state.customBlockedDomains }))) {
          state.customBlockedDomains = prev;
        }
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
        btn.title = `Xóa ngoại lệ ${domain}`;
        btn.setAttribute('aria-label', `Xóa ngoại lệ ${domain}`);
        btn.addEventListener('click', async () => {
          const prev = state.whitelistedDomains;
          state.whitelistedDomains = prev.filter(
            (d) => sanitizeDomain(d) !== domain
          );
          if (!(await saveStorage({ whitelistedDomains: state.whitelistedDomains }))) {
            state.whitelistedDomains = prev;
          }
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

  if (btnPowerHero) {
    btnPowerHero.addEventListener('click', async () => {
      const prev = state.globalEnabled;
      state.globalEnabled = !prev;
      if (!(await saveStorage({ globalEnabled: state.globalEnabled }))) {
        state.globalEnabled = prev;
      }
      renderUI();
    });
  }

  if (toggleYoutube) {
    toggleYoutube.addEventListener('change', async () => {
      const prev = state.youtubeAdShield;
      state.youtubeAdShield = toggleYoutube.checked;
      if (await saveStorage({ youtubeAdShield: state.youtubeAdShield })) {
        statusMsg.textContent = state.youtubeAdShield
          ? 'Đã bật lá chắn YouTube 2 tầng (im lặng).'
          : 'Đã tắt lá chắn quảng cáo YouTube.';
      } else {
        state.youtubeAdShield = prev;
      }
      renderUI();
    });
  }

  if (btnResetYtCount) {
    btnResetYtCount.addEventListener('click', async () => {
      const prev = state.ytAdsSkipped;
      state.ytAdsSkipped = 0;
      if (await saveStorage({ ytAdsSkipped: 0 })) {
        statusMsg.textContent = 'Đã đặt lại bộ đếm QC YouTube.';
      } else {
        state.ytAdsSkipped = prev;
      }
      renderUI();
    });
  }

  toggleStrip.addEventListener('change', async () => {
    const prev = state.stripTracking;
    state.stripTracking = toggleStrip.checked;
    if (await saveStorage({ stripTracking: state.stripTracking })) {
      statusMsg.textContent = state.stripTracking
        ? 'Đã bật xóa tham số fbclid/utm trên liên kết GET.'
        : 'Đã tắt xóa tham số theo dõi link.';
    } else {
      state.stripTracking = prev;
      renderUI();
    }
  });

  toggleWhitelist.addEventListener('change', async () => {
    if (!cleanHost) return;
    const prevWl = state.whitelistedDomains;
    const prevCustom = state.customBlockedDomains;
    if (toggleWhitelist.checked) {
      if (!prevWl.some((d) => sanitizeDomain(d) === cleanHost)) {
        state.whitelistedDomains = [cleanHost, ...prevWl.map(sanitizeDomain).filter(Boolean)].slice(0, 500);
      }
      state.customBlockedDomains = prevCustom.filter((d) => d !== cleanHost);
      if (
        await saveStorage({
          whitelistedDomains: state.whitelistedDomains,
          customBlockedDomains: state.customBlockedDomains,
        })
      ) {
        statusMsg.textContent = 'Đã tạm tắt chặn cho trang này. Bấm F5 để áp dụng bộ lọc mạng.';
      } else {
        state.whitelistedDomains = prevWl;
        state.customBlockedDomains = prevCustom;
      }
    } else {
      const matched = findMatchingWhitelistDomain(cleanHost, prevWl);
      state.whitelistedDomains = removeMatchingWhitelistDomains(cleanHost, prevWl);
      if (await saveStorage({ whitelistedDomains: state.whitelistedDomains })) {
        statusMsg.textContent =
          matched && matched !== cleanHost
            ? `Đã gỡ ${matched} khỏi danh sách bỏ qua. Bấm F5 để áp dụng.`
            : 'Đã bật chặn lại trên trang này. Bấm F5 để áp dụng.';
      } else {
        state.whitelistedDomains = prevWl;
      }
    }
    renderUI();
  });

  async function triggerContentTool(type, fallbackErr) {
    if (!activeTab?.id) return;
    try {
      const res = await chrome.tabs.sendMessage(activeTab.id, { type });
      if (res?.ok) window.close();
      else statusMsg.textContent = res?.error || fallbackErr;
    } catch {
      statusMsg.textContent = 'Hãy bấm F5 tải lại trang trước rồi thử lại.';
    }
  }

  if (btnZap) {
    btnZap.addEventListener('click', () => triggerContentTool('START_ZAPPER', 'Không thể bật tia xóa lúc này.'));
  }

  btnPick.addEventListener('click', () => triggerContentTool('START_PICKER', 'Không thể bật bộ chọn lúc này.'));

  btnUndoHidden.addEventListener('click', async () => {
    const storageKey = cleanHost || rawHost;
    if (!storageKey) return;
    const list = state.hiddenSelectorsByDomain[storageKey];
    if (!Array.isArray(list) || list.length === 0) return;
    const prevList = list.slice();
    list.pop();
    if (list.length === 0) delete state.hiddenSelectorsByDomain[storageKey];
    if (await saveStorage({ hiddenSelectorsByDomain: state.hiddenSelectorsByDomain })) {
      statusMsg.textContent = 'Đã hoàn tác phần tử ẩn gần nhất.';
    } else {
      state.hiddenSelectorsByDomain[storageKey] = prevList;
    }
    renderUI();
  });

  btnResetHidden.addEventListener('click', async () => {
    const storageKey = cleanHost || rawHost;
    if (!storageKey) return;
    const prevList = state.hiddenSelectorsByDomain[storageKey];
    delete state.hiddenSelectorsByDomain[storageKey];
    if (await saveStorage({ hiddenSelectorsByDomain: state.hiddenSelectorsByDomain })) {
      statusMsg.textContent = 'Đã khôi phục tất cả phần tử đã ẩn.';
    } else if (prevList !== undefined) {
      state.hiddenSelectorsByDomain[storageKey] = prevList;
    }
    renderUI();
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
    for (const k of Object.keys(DEFAULT_STATE)) {
      if (changes[k]) {
        state[k] = changes[k].newValue === undefined ? getDefaultValue(k) : changes[k].newValue;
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
