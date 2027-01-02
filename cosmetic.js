(() => {
  'use strict';
  if (window.__CWSL_LOADED__) return;
  window.__CWSL_LOADED__ = true;

  const STYLE_ID = 'cwsl-style';
  const PICKER_HOST_ID = 'cwsl-picker-host';
  const GENERIC_AD_SELECTORS = [
    'ins.adsbygoogle',
    '[id^="google_ads_iframe"]',
    '[id^="div-gpt-ad"]',
    '.adsbygoogle',
    '.admicro-ad',
    '[id^="admzone"]',
    '.taboola-widget',
    '[id^="taboola-"]',
    '.OUTBRAIN',
    '[data-ad-slot]',
    '[data-ad-unit]',
  ];

  const SAFE_PICK_ATTRS = [
    'data-ad-slot',
    'data-ad-unit',
    'data-ad',
    'data-ad-client',
    'data-banner',
    'data-widget',
    'data-testid',
  ];

  const PICKER_CSS = [
    ':host{all:initial !important;display:block !important;position:fixed !important;inset:0 !important;width:100vw !important;height:100vh !important;pointer-events:none !important;z-index:2147483647 !important;visibility:visible !important;opacity:1 !important;transform:none !important;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif !important}',
    '.shield{position:fixed;inset:0;width:100vw;height:100vh;background:transparent;pointer-events:auto;cursor:crosshair;z-index:1}',
    '.box{position:fixed;border:2px solid #ef4444;background:rgba(239,68,68,.16);border-radius:6px;box-sizing:border-box;pointer-events:none;display:none;z-index:2}',
    '.box.locked{border-color:#f59e0b;background:rgba(245,158,11,.18);box-shadow:0 0 0 2px rgba(245,158,11,.32)}',
    '.box.zapper{border-color:#ec4899;background:rgba(236,72,153,.18);box-shadow:0 0 0 2px rgba(236,72,153,.38),inset 0 0 18px rgba(236,72,153,.14)}',
    '@media (prefers-reduced-motion:no-preference){.box{transition:left 90ms ease-out,top 90ms ease-out,width 90ms ease-out,height 90ms ease-out,border-color 140ms ease,background-color 140ms ease}}',
    '.hud{position:fixed;top:12px;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:6px;flex-wrap:wrap;justify-content:center;max-width:calc(100vw - 24px);padding:7px 11px;background:rgba(15,23,42,.92);backdrop-filter:blur(12px);color:#f8fafc;border:1px solid #ef4444;border-radius:13px;box-shadow:0 12px 30px rgba(0,0,0,.48);pointer-events:auto;font-size:12px;z-index:3}',
    '.hud.zapper{border-color:#ec4899;box-shadow:0 12px 30px rgba(236,72,153,.28)}',
    '.zap-tag{font-weight:700;color:#f9a8d4;white-space:nowrap}',
    '.sel{max-width:250px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#fca5a5;font-family:ui-monospace,Consolas,monospace;font-size:11px;padding:2px 6px;background:#1e293b;border-radius:5px}',
    '.cnt{font-size:11px;color:#cbd5e1;white-space:nowrap}',
    '.btn{border:1px solid #334155;background:#1e293b;color:#f1f5f9;border-radius:6px;padding:4px 8px;font-size:11.5px;cursor:pointer}',
    '.btn:hover:not(:disabled){background:#334155}',
    '.btn:disabled{opacity:.45;cursor:default}',
    '.hide{background:#ef4444;border-color:#ef4444;color:#fff;font-weight:600}',
    '.hide:hover:not(:disabled){background:#dc2626}',
  ].join('');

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

  const rawHost = (location.hostname || '').toLowerCase().replace(/^www\./, '').replace(/\.$/, '');
  const cleanHost = sanitizeDomain(rawHost);
  const storageHost = cleanHost || rawHost;

  let pickerActive = false;
  let zapperActive = false;
  let zappedStack = [];
  let zapCountEl = null;
  let btnZapUndo = null;
  let selectionLocked = false;
  let pickerHost = null;
  let pickerShield = null;
  let highlightBox = null;
  let selPreview = null;
  let countLabel = null;
  let btnHide = null;
  let btnParent = null;
  let btnChild = null;
  let btnUnlock = null;
  let selectedEl = null;
  let childStack = [];
  let currentSelector = '';
  let currentAllowed = true;

  function isDomainWhitelisted(targetCleanHost, list) {
    if (!targetCleanHost || !Array.isArray(list) || list.length === 0) return false;
    return list.some((raw) => {
      const d = sanitizeDomain(raw);
      return Boolean(d && (targetCleanHost === d || targetCleanHost.endsWith(`.${d}`)));
    });
  }

  function applyCosmeticCss(state) {
    let styleEl = document.getElementById(STYLE_ID);
    const enabled = Boolean(state.globalEnabled);
    const whitelisted = isDomainWhitelisted(cleanHost, state.whitelistedDomains);
    currentAllowed = enabled && !whitelisted;

    if (!currentAllowed) {
      if (pickerActive) stopPicker();
      if (zapperActive) stopZapper();
      styleEl?.remove();
      return;
    }

    const customSelectors = ((state.hiddenSelectorsByDomain && state.hiddenSelectorsByDomain[storageHost]) || []).filter(
      (sel) => {
        if (!sel || typeof sel !== 'string' || /[{}]|\/\*|\*\/|;/.test(sel)) return false;
        try {
          document.querySelector(sel);
          return true;
        } catch {
          return false;
        }
      }
    );
    const rules = [`:is(${GENERIC_AD_SELECTORS.join(',')}):not(html):not(body) { display: none !important; }`];
    if (customSelectors.length > 0) {
      rules.push(`:is(${customSelectors.join(', ')}):not(html):not(body) { display: none !important; }`);
    }

    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = STYLE_ID;
      (document.head || document.documentElement).appendChild(styleEl);
    }
    styleEl.textContent = rules.join('\n');
  }

  async function loadAndApply() {
    if (!chrome?.storage?.local) return;
    try {
      const state = await chrome.storage.local.get({
        globalEnabled: true,
        whitelistedDomains: [],
        hiddenSelectorsByDomain: {},
      });
      applyCosmeticCss(state);
    } catch {
      // Ignore context invalidation after reload
    }
  }

  function isSafeTarget(el) {
    if (!el || el.nodeType !== Node.ELEMENT_NODE) return false;
    if (el === document.documentElement || el === document.body || el.id === PICKER_HOST_ID) return false;
    const tag = (el.tagName || '').toLowerCase();
    if (tag === 'html' || tag === 'body' || tag === 'head') return false;
    const rect = el.getBoundingClientRect();
    const vpArea = Math.max(1, window.innerWidth * window.innerHeight);
    if (rect.width * rect.height > vpArea * 0.8) return false;
    return true;
  }

  function escAttr(val) {
    return String(val).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  }

  function tryCandidateSelector(sel) {
    if (!sel) return null;
    try {
      const matches = Array.from(document.querySelectorAll(sel));
      if (matches.length === 0 || matches.length > 20) return null;
      const vpArea = Math.max(1, window.innerWidth * window.innerHeight);
      for (const m of matches) {
        if (m === document.body || m === document.documentElement) return null;
        const r = m.getBoundingClientRect();
        if (r.width * r.height > vpArea * 0.8) return null;
      }
      return { selector: sel, matchCount: matches.length };
    } catch {
      return null;
    }
  }

  function getStableClasses(el) {
    if (!el.classList || el.classList.length === 0) return [];
    return Array.from(el.classList)
      .filter((c) => c && !c.startsWith('cwsl-') && /^[A-Za-z][A-Za-z0-9_-]*$/.test(c))
      .slice(0, 2);
  }

  function buildSelector(el) {
    if (!isSafeTarget(el)) return { selector: '', matchCount: 0 };

    if (el.id && /^[A-Za-z][A-Za-z0-9_-]*$/.test(el.id)) {
      const res = tryCandidateSelector(`#${CSS.escape(el.id)}`);
      if (res) return res;
    }

    const tag = el.tagName.toLowerCase();

    for (const attr of SAFE_PICK_ATTRS) {
      const val = (el.getAttribute(attr) || '').trim();
      if (val && val.length <= 80 && !/[\r\n{}]/.test(val)) {
        const res = tryCandidateSelector(`${tag}[${attr}="${escAttr(val)}"]`);
        if (res) return res;
      }
    }

    if (tag === 'iframe') {
      const src = (el.getAttribute('src') || '').trim();
      if (src && !/^about:/i.test(src)) {
        try {
          const u = new URL(src, `https://${rawHost || 'example.invalid'}/`);
          if (u.hostname && u.hostname !== rawHost && u.hostname !== 'example.invalid') {
            const byHost = tryCandidateSelector(`iframe[src*="${escAttr(u.hostname)}"]`);
            if (byHost) return byHost;
          }
          if (u.pathname && u.pathname.length > 1) {
            const slice = u.pathname.slice(0, 48);
            const byPath = tryCandidateSelector(`iframe[src*="${escAttr(slice)}"]`);
            if (byPath) return byPath;
          }
        } catch {
          // Ignore malformed iframe src
        }
      }
      const nameAttr = (el.getAttribute('name') || el.getAttribute('title') || '').trim();
      if (nameAttr && nameAttr.length <= 64 && !/[\r\n{}]/.test(nameAttr)) {
        const attrKey = el.getAttribute('name') ? 'name' : 'title';
        const byName = tryCandidateSelector(`iframe[${attrKey}="${escAttr(nameAttr)}"]`);
        if (byName) return byName;
      }
    }

    // Require stable classes on target element itself — NEVER fall back to positional :nth-of-type!
    const targetClasses = getStableClasses(el);
    if (targetClasses.length === 0) {
      return { selector: '', matchCount: 0 };
    }

    const leafPart = `${tag}.${targetClasses.map((c) => CSS.escape(c)).join('.')}`;
    const directLeaf = tryCandidateSelector(leafPart);
    if (directLeaf && directLeaf.matchCount <= 3) {
      return directLeaf;
    }

    const parts = [leafPart];
    let cur = el.parentElement;
    let depth = 0;
    let best = directLeaf;
    while (
      cur &&
      cur.nodeType === Node.ELEMENT_NODE &&
      cur !== document.body &&
      cur !== document.documentElement &&
      depth < 4
    ) {
      if (cur.id && /^[A-Za-z][A-Za-z0-9_-]*$/.test(cur.id)) {
        parts.unshift(`#${CSS.escape(cur.id)}`);
        const cand = tryCandidateSelector(parts.join(' > '));
        if (cand) return cand;
        break;
      }
      const pTag = cur.tagName.toLowerCase();
      const pClasses = getStableClasses(cur);
      parts.unshift(
        pClasses.length > 0 ? `${pTag}.${pClasses.map((c) => CSS.escape(c)).join('.')}` : pTag
      );
      const cand = tryCandidateSelector(parts.join(' > '));
      if (cand) {
        best = cand;
        if (cand.matchCount === 1) return cand;
      }
      cur = cur.parentElement;
      depth += 1;
    }

    return best || { selector: '', matchCount: 0 };
  }

  function updateHighlight() {
    if (!pickerActive || !highlightBox || !selectedEl || !selectedEl.isConnected) {
      if (highlightBox) highlightBox.style.display = 'none';
      return;
    }
    const r = selectedEl.getBoundingClientRect();
    highlightBox.style.display = 'block';
    highlightBox.classList.toggle('locked', selectionLocked);
    highlightBox.style.left = `${r.left}px`;
    highlightBox.style.top = `${r.top}px`;
    highlightBox.style.width = `${Math.max(0, r.width)}px`;
    highlightBox.style.height = `${Math.max(0, r.height)}px`;
  }

  function updateHudStatus() {
    if (!selPreview || !countLabel || !btnHide) return;
    if (!selectedEl) {
      selPreview.textContent = 'Bấm vào quảng cáo để khóa chọn…';
      countLabel.textContent = '';
      btnHide.disabled = true;
      if (btnUnlock) btnUnlock.disabled = true;
      return;
    }
    selPreview.textContent = currentSelector || 'Không có id/class ổn định (dùng ↑ Cha)';
    if (currentSelector) {
      countLabel.textContent = `${selectionLocked ? 'Đã khóa · ' : ''}Khớp ${
        tryCandidateSelector(currentSelector)?.matchCount || 1
      }`;
    } else {
      countLabel.textContent = 'Không an toàn';
    }
    btnHide.disabled = !currentSelector;
    if (btnUnlock) btnUnlock.disabled = !selectionLocked;
  }

  function setSelectedElement(el, resetStack = true) {
    if (!el || el.nodeType !== Node.ELEMENT_NODE || el.id === PICKER_HOST_ID) return;
    if (el === document.documentElement || el === document.body) return;
    if (resetStack) childStack = [];
    selectedEl = el;
    const { selector } = buildSelector(el);
    currentSelector = selector;
    btnParent.disabled =
      !el.parentElement ||
      el.parentElement === document.body ||
      el.parentElement === document.documentElement;
    btnChild.disabled = childStack.length === 0;
    updateHudStatus();
    updateHighlight();
  }

  function stepParent() {
    if (!selectedEl || !selectedEl.parentElement || selectedEl.parentElement === document.body) return;
    selectionLocked = true;
    childStack.push(selectedEl);
    setSelectedElement(selectedEl.parentElement, false);
  }

  function stepChild() {
    if (childStack.length === 0) return;
    selectionLocked = true;
    const next = childStack.pop();
    if (next && next.isConnected) setSelectedElement(next, false);
  }

  async function commitHide() {
    const sel = currentSelector;
    stopPicker();
    if (!sel || !storageHost) return;
    try {
      const res = await chrome.storage.local.get({ hiddenSelectorsByDomain: {} });
      const map = res.hiddenSelectorsByDomain || {};
      const list = Array.isArray(map[storageHost]) ? map[storageHost] : [];
      if (!list.includes(sel)) {
        list.push(sel);
        map[storageHost] = list.slice(-50);
        await chrome.storage.local.set({ hiddenSelectorsByDomain: map });
      }
    } catch {
      // Ignore storage error
    }
  }

  function elementUnderPoint(clientX, clientY) {
    if (!pickerShield || typeof document.elementFromPoint !== 'function') return null;
    pickerShield.style.pointerEvents = 'none';
    let el = null;
    try {
      el = document.elementFromPoint(clientX, clientY);
    } finally {
      pickerShield.style.pointerEvents = 'auto';
    }
    if (!el || el === pickerHost || (pickerHost && pickerHost.contains(el))) return null;
    return el;
  }

  function swallowEvent(e) {
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
  }

  function onShieldMove(e) {
    if (!pickerActive || selectionLocked) return;
    const el = elementUnderPoint(e.clientX, e.clientY);
    if (el && el !== selectedEl) {
      setSelectedElement(el, true);
    }
  }

  function onShieldClick(e) {
    if (!pickerActive) return;
    swallowEvent(e);
    const el = elementUnderPoint(e.clientX, e.clientY);
    if (el && el !== document.body && el !== document.documentElement) {
      selectionLocked = true;
      setSelectedElement(el, true);
    } else if (selectedEl) {
      selectionLocked = true;
      updateHudStatus();
      updateHighlight();
    }
  }

  function onShieldWheel(e) {
    if (!pickerActive && !zapperActive) return;
    e.preventDefault();
    if (e.altKey && pickerActive) {
      if (e.deltaY < 0) stepParent();
      else stepChild();
      return;
    }
    const dx = Number(e.deltaX) || 0;
    const dy = Number(e.deltaY) || 0;
    const target = elementUnderPoint(e.clientX, e.clientY);
    let scrolled = false;
    if (target && typeof window.getComputedStyle === 'function') {
      let cur = target;
      while (cur && cur !== document.body && cur !== document.documentElement) {
        const st = window.getComputedStyle(cur);
        const oy = st?.overflowY;
        if ((oy === 'auto' || oy === 'scroll' || oy === 'overlay') && cur.scrollHeight > cur.clientHeight + 1) {
          const prev = cur.scrollTop;
          cur.scrollTop += dy;
          if (cur.scrollTop !== prev) {
            scrolled = true;
            break;
          }
        }
        cur = cur.parentElement;
      }
    }
    if (!scrolled && typeof window.scrollBy === 'function') {
      window.scrollBy(dx, dy);
    }
    if (zapperActive) updateZapperHighlight();
    else updateHighlight();
  }

  function onKeyDown(e) {
    if (!pickerActive) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      stopPicker();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      stepParent();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      stepChild();
    } else if (e.key === 'Enter' && currentSelector) {
      e.preventDefault();
      commitHide();
    }
  }

  function stopPicker() {
    pickerActive = false;
    selectionLocked = false;
    selectedEl = null;
    childStack = [];
    currentSelector = '';
    if (pickerHost) {
      pickerHost.remove();
      pickerHost = null;
    }
    pickerShield = null;
    highlightBox = null;
    selPreview = null;
    countLabel = null;
    btnHide = null;
    btnParent = null;
    btnChild = null;
    btnUnlock = null;
    document.removeEventListener('keydown', onKeyDown, true);
    window.removeEventListener('scroll', updateHighlight, true);
    window.removeEventListener('resize', updateHighlight, true);
  }

  function applyHostIsolationStyles(el) {
    const props = [
      ['display', 'block'],
      ['position', 'fixed'],
      ['inset', '0px'],
      ['width', '100vw'],
      ['height', '100vh'],
      ['pointer-events', 'none'],
      ['z-index', '2147483647'],
      ['visibility', 'visible'],
      ['opacity', '1'],
    ];
    for (const [k, v] of props) {
      el.style.setProperty(k, v, 'important');
    }
  }

  function stopZapper() {
    zapperActive = false;
    zappedStack = [];
    selectedEl = null;
    if (pickerHost) {
      pickerHost.remove();
      pickerHost = null;
    }
    pickerShield = null;
    highlightBox = null;
    zapCountEl = null;
    btnZapUndo = null;
    document.removeEventListener('keydown', onZapperKeyDown, true);
    window.removeEventListener('scroll', updateZapperHighlight, true);
    window.removeEventListener('resize', updateZapperHighlight, true);
  }

  function isSafeZapTarget(el) {
    if (!el || el.nodeType !== Node.ELEMENT_NODE) return false;
    if (el === document.documentElement || el === document.body || el.id === PICKER_HOST_ID) return false;
    const tag = (el.tagName || '').toLowerCase();
    if (tag === 'html' || tag === 'body' || tag === 'head') return false;
    const r = el.getBoundingClientRect();
    const vpArea = Math.max(1, window.innerWidth * window.innerHeight);
    if (r.width * r.height > vpArea * 0.85) return false;
    return true;
  }

  function updateZapperHighlight() {
    if (!zapperActive || !highlightBox || !selectedEl || !selectedEl.isConnected) {
      if (highlightBox) highlightBox.style.display = 'none';
      return;
    }
    const r = selectedEl.getBoundingClientRect();
    highlightBox.style.display = 'block';
    highlightBox.className = 'box zapper';
    highlightBox.style.left = `${r.left}px`;
    highlightBox.style.top = `${r.top}px`;
    highlightBox.style.width = `${Math.max(0, r.width)}px`;
    highlightBox.style.height = `${Math.max(0, r.height)}px`;
  }

  function updateZapperHud() {
    if (zapCountEl) zapCountEl.textContent = `Đã xóa: ${zappedStack.length}`;
    if (btnZapUndo) btnZapUndo.disabled = zappedStack.length === 0;
  }

  function undoZap() {
    const entry = zappedStack.pop();
    if (entry && entry.el && entry.el.isConnected) {
      if (entry.prevVal) entry.el.style.setProperty('display', entry.prevVal, entry.prevPrio || '');
      else entry.el.style.removeProperty('display');
    }
    updateZapperHud();
  }

  function onZapperMove(e) {
    if (!zapperActive) return;
    const el = elementUnderPoint(e.clientX, e.clientY);
    if (el && isSafeZapTarget(el)) {
      if (el !== selectedEl) {
        selectedEl = el;
        updateZapperHighlight();
      }
    } else {
      selectedEl = null;
      if (highlightBox) highlightBox.style.display = 'none';
    }
  }

  function onZapperClick(e) {
    if (!zapperActive) return;
    swallowEvent(e);
    const el = elementUnderPoint(e.clientX, e.clientY);
    if (!isSafeZapTarget(el)) return;
    const prevVal = el.style.getPropertyValue('display');
    const prevPrio = el.style.getPropertyPriority('display');
    el.style.setProperty('display', 'none', 'important');
    zappedStack.push({ el, prevVal, prevPrio });
    selectedEl = null;
    if (highlightBox) highlightBox.style.display = 'none';
    updateZapperHud();
  }

  function onZapperKeyDown(e) {
    if (!zapperActive) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      stopZapper();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      undoZap();
    }
  }

  function startZapper() {
    if (pickerActive) stopPicker();
    if (zapperActive || !currentAllowed) return false;
    zapperActive = true;
    zappedStack = [];

    pickerHost = document.createElement('div');
    pickerHost.id = PICKER_HOST_ID;
    applyHostIsolationStyles(pickerHost);
    const shadow = pickerHost.attachShadow({ mode: 'closed' });

    const style = document.createElement('style');
    style.textContent = PICKER_CSS;

    pickerShield = document.createElement('div');
    pickerShield.className = 'shield';
    for (const evt of ['mousedown', 'pointerdown', 'mouseup', 'pointerup', 'auxclick', 'contextmenu']) {
      pickerShield.addEventListener(evt, swallowEvent);
    }
    pickerShield.addEventListener('mousemove', onZapperMove);
    pickerShield.addEventListener('click', onZapperClick);
    pickerShield.addEventListener('wheel', onShieldWheel, { passive: false });

    highlightBox = document.createElement('div');
    highlightBox.className = 'box zapper';

    const hud = document.createElement('div');
    hud.className = 'hud zapper';

    const tag = document.createElement('span');
    tag.className = 'zap-tag';
    tag.textContent = 'Tia xóa nhanh';

    zapCountEl = document.createElement('span');
    zapCountEl.className = 'cnt';
    zapCountEl.textContent = 'Đã xóa: 0';

    btnZapUndo = document.createElement('button');
    btnZapUndo.type = 'button';
    btnZapUndo.className = 'btn';
    btnZapUndo.textContent = 'Hoàn tác (Ctrl+Z)';
    btnZapUndo.disabled = true;
    btnZapUndo.addEventListener('click', (e) => {
      e.stopPropagation();
      undoZap();
    });

    const btnDone = document.createElement('button');
    btnDone.type = 'button';
    btnDone.className = 'btn hide';
    btnDone.style.background = '#db2777';
    btnDone.style.borderColor = '#db2777';
    btnDone.textContent = 'Xong (Esc)';
    btnDone.addEventListener('click', (e) => {
      e.stopPropagation();
      stopZapper();
    });

    hud.append(tag, zapCountEl, btnZapUndo, btnDone);
    shadow.append(style, pickerShield, highlightBox, hud);
    (document.body || document.documentElement).appendChild(pickerHost);

    document.addEventListener('keydown', onZapperKeyDown, true);
    window.addEventListener('scroll', updateZapperHighlight, true);
    window.addEventListener('resize', updateZapperHighlight, true);
    return true;
  }

  function startPicker() {
    if (zapperActive) stopZapper();
    if (pickerActive || !currentAllowed) return false;
    pickerActive = true;
    selectionLocked = false;

    pickerHost = document.createElement('div');
    pickerHost.id = PICKER_HOST_ID;
    applyHostIsolationStyles(pickerHost);
    const shadow = pickerHost.attachShadow({ mode: 'closed' });

    const style = document.createElement('style');
    style.textContent = PICKER_CSS;

    pickerShield = document.createElement('div');
    pickerShield.className = 'shield';
    for (const evt of ['mousedown', 'pointerdown', 'mouseup', 'pointerup', 'auxclick', 'contextmenu']) {
      pickerShield.addEventListener(evt, swallowEvent);
    }
    pickerShield.addEventListener('mousemove', onShieldMove);
    pickerShield.addEventListener('click', onShieldClick);
    pickerShield.addEventListener('wheel', onShieldWheel, { passive: false });

    highlightBox = document.createElement('div');
    highlightBox.className = 'box';

    const hud = document.createElement('div');
    hud.className = 'hud';

    selPreview = document.createElement('span');
    selPreview.className = 'sel';
    selPreview.textContent = 'Bấm vào quảng cáo để khóa chọn…';

    countLabel = document.createElement('span');
    countLabel.className = 'cnt';
    countLabel.textContent = '';

    btnParent = document.createElement('button');
    btnParent.type = 'button';
    btnParent.className = 'btn';
    btnParent.textContent = '↑ Cha';
    btnParent.disabled = true;
    btnParent.addEventListener('click', (e) => {
      e.stopPropagation();
      stepParent();
    });

    btnChild = document.createElement('button');
    btnChild.type = 'button';
    btnChild.className = 'btn';
    btnChild.textContent = '↓ Con';
    btnChild.disabled = true;
    btnChild.addEventListener('click', (e) => {
      e.stopPropagation();
      stepChild();
    });

    btnUnlock = document.createElement('button');
    btnUnlock.type = 'button';
    btnUnlock.className = 'btn';
    btnUnlock.textContent = 'Chọn lại';
    btnUnlock.disabled = true;
    btnUnlock.addEventListener('click', (e) => {
      e.stopPropagation();
      selectionLocked = false;
      updateHudStatus();
      updateHighlight();
    });

    btnHide = document.createElement('button');
    btnHide.type = 'button';
    btnHide.className = 'btn hide';
    btnHide.textContent = 'Ẩn';
    btnHide.disabled = true;
    btnHide.addEventListener('click', (e) => {
      e.stopPropagation();
      commitHide();
    });

    const btnCancel = document.createElement('button');
    btnCancel.type = 'button';
    btnCancel.className = 'btn';
    btnCancel.textContent = 'Hủy (Esc)';
    btnCancel.addEventListener('click', (e) => {
      e.stopPropagation();
      stopPicker();
    });

    hud.append(selPreview, countLabel, btnParent, btnChild, btnUnlock, btnHide, btnCancel);
    shadow.append(style, pickerShield, highlightBox, hud);
    (document.body || document.documentElement).appendChild(pickerHost);

    document.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('scroll', updateHighlight, true);
    window.addEventListener('resize', updateHighlight, true);
    return true;
  }

  chrome.runtime?.onMessage?.addListener((message, sender, sendResponse) => {
    if (!message || !message.type) return;
    if (message.type === 'START_PICKER' || message.type === 'START_ZAPPER') {
      if (sender?.tab) return;
      (async () => {
        try {
          if (chrome?.storage?.local) {
            const state = await chrome.storage.local.get({
              globalEnabled: true,
              whitelistedDomains: [],
            });
            currentAllowed =
              Boolean(state.globalEnabled) && !isDomainWhitelisted(cleanHost, state.whitelistedDomains);
          }
        } catch {
          // Keep last known currentAllowed
        }
        if (!currentAllowed) {
          sendResponse({ ok: false, error: 'Đang tạm tắt hoặc bỏ qua trang này.' });
          return;
        }
        const started = message.type === 'START_ZAPPER' ? startZapper() : startPicker();
        sendResponse({ ok: Boolean(started || pickerActive || zapperActive) });
      })();
      return true;
    }
  });

  chrome.storage?.onChanged?.addListener((changes, areaName) => {
    if (areaName !== 'local') return;
    if (changes.globalEnabled || changes.whitelistedDomains || changes.hiddenSelectorsByDomain) {
      loadAndApply();
    }
  });

  loadAndApply();
})();
