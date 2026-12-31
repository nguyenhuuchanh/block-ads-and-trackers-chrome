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

  const PICKER_CSS = [
    ':host{all:initial;position:fixed;inset:0;pointer-events:none;z-index:2147483647;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}',
    '.box{position:fixed;border:2px solid #ef4444;background:rgba(239,68,68,.16);border-radius:4px;box-sizing:border-box;pointer-events:none;display:none}',
    '.hud{position:fixed;top:12px;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:6px;flex-wrap:wrap;justify-content:center;max-width:calc(100vw - 24px);padding:7px 10px;background:#0f172a;color:#f8fafc;border:1px solid #ef4444;border-radius:12px;box-shadow:0 10px 28px rgba(0,0,0,.48);pointer-events:auto;font-size:12px}',
    '.sel{max-width:260px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#fca5a5;font-family:ui-monospace,Consolas,monospace;font-size:11px;padding:2px 6px;background:#1e293b;border-radius:5px}',
    '.cnt{font-size:11px;color:#cbd5e1;white-space:nowrap}',
    '.btn{border:1px solid #334155;background:#1e293b;color:#f1f5f9;border-radius:6px;padding:4px 8px;font-size:11.5px;cursor:pointer}',
    '.btn:hover:not(:disabled){background:#334155}',
    '.btn:disabled{opacity:.45;cursor:default}',
    '.hide{background:#ef4444;border-color:#ef4444;color:#fff;font-weight:600}',
    '.hide:hover:not(:disabled){background:#dc2626}',
  ].join('');

  const host = (location.hostname || '').toLowerCase().replace(/^www\./, '');
  let pickerActive = false;
  let pickerHost = null;
  let highlightBox = null;
  let selPreview = null;
  let countLabel = null;
  let btnHide = null;
  let btnParent = null;
  let btnChild = null;
  let selectedEl = null;
  let childStack = [];
  let currentSelector = '';

  function isDomainWhitelisted(targetHost, list) {
    if (!targetHost || !Array.isArray(list) || list.length === 0) return false;
    return list.some((raw) => {
      const d = String(raw || '').trim().toLowerCase().replace(/^www\./, '').replace(/\.$/, '');
      return Boolean(d && (targetHost === d || targetHost.endsWith(`.${d}`)));
    });
  }

  function applyCosmeticCss(state) {
    let styleEl = document.getElementById(STYLE_ID);
    const enabled = Boolean(state.globalEnabled);
    const whitelisted = isDomainWhitelisted(host, state.whitelistedDomains);

    if (!enabled || whitelisted) {
      styleEl?.remove();
      return;
    }

    const customSelectors = ((state.hiddenSelectorsByDomain && state.hiddenSelectorsByDomain[host]) || []).filter(
      (sel) => {
        if (!sel || typeof sel !== 'string' || /[{}]/.test(sel)) return false;
        try {
          document.querySelector(sel);
          return true;
        } catch {
          return false;
        }
      }
    );
    const rules = [`:is(${GENERIC_AD_SELECTORS.join(',')}) { display: none !important; }`];
    if (customSelectors.length > 0) {
      rules.push(`${customSelectors.join(', ')} { display: none !important; }`);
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
      if (host && chrome?.runtime?.sendMessage) {
        await chrome.runtime.sendMessage({ type: 'REFRESH_BADGE', host });
      }
    } catch {
      // Ignore context invalidation after reload
    }
  }

  function isPickerNode(target) {
    return Boolean(pickerHost && (target === pickerHost || pickerHost.contains(target)));
  }

  function isSafeTarget(el) {
    if (!el || el.nodeType !== Node.ELEMENT_NODE) return false;
    if (el === document.documentElement || el === document.body || el.id === PICKER_HOST_ID) return false;
    const rect = el.getBoundingClientRect();
    const vpArea = Math.max(1, window.innerWidth * window.innerHeight);
    if (rect.width * rect.height > vpArea * 0.8) return false;
    return true;
  }

  function buildSelector(el) {
    if (!isSafeTarget(el)) return { selector: '', matchCount: 0 };
    if (el.id && /^[A-Za-z][A-Za-z0-9_-]*$/.test(el.id)) {
      const idSel = `#${CSS.escape(el.id)}`;
      try {
        return { selector: idSel, matchCount: document.querySelectorAll(idSel).length };
      } catch {
        return { selector: '', matchCount: 0 };
      }
    }

    const parts = [];
    let cur = el;
    let depth = 0;
    while (
      cur &&
      cur.nodeType === Node.ELEMENT_NODE &&
      cur !== document.body &&
      cur !== document.documentElement &&
      depth < 5
    ) {
      if (cur !== el && cur.id && /^[A-Za-z][A-Za-z0-9_-]*$/.test(cur.id)) {
        parts.unshift(`#${CSS.escape(cur.id)}`);
        break;
      }
      const tag = cur.tagName.toLowerCase();
      let part = tag;
      let hasUniqueClass = false;
      if (cur.classList && cur.classList.length > 0) {
        const cleanClasses = Array.from(cur.classList)
          .filter((c) => c && !c.startsWith('cwsl-') && /^[A-Za-z0-9_-]+$/.test(c))
          .slice(0, 2);
        if (cleanClasses.length > 0) {
          part += '.' + cleanClasses.map((c) => CSS.escape(c)).join('.');
          if (cur.parentElement) {
            try {
              hasUniqueClass = cur.parentElement.querySelectorAll(`:scope > ${part}`).length === 1;
            } catch {
              hasUniqueClass = false;
            }
          }
        }
      }
      if (!hasUniqueClass && cur.parentElement) {
        const sameTag = Array.from(cur.parentElement.children).filter((c) => c.tagName === cur.tagName);
        if (sameTag.length > 1) {
          part += `:nth-of-type(${sameTag.indexOf(cur) + 1})`;
        }
      }
      parts.unshift(part);
      cur = cur.parentElement;
      depth += 1;
    }

    const selector = parts.join(' > ');
    if (!selector) return { selector: '', matchCount: 0 };
    try {
      const matchCount = document.querySelectorAll(selector).length;
      if (matchCount === 0 || matchCount > 20) return { selector: '', matchCount };
      return { selector, matchCount };
    } catch {
      return { selector: '', matchCount: 0 };
    }
  }

  function updateHighlight() {
    if (!pickerActive || !highlightBox || !selectedEl || !selectedEl.isConnected) {
      if (highlightBox) highlightBox.style.display = 'none';
      return;
    }
    const r = selectedEl.getBoundingClientRect();
    highlightBox.style.display = 'block';
    highlightBox.style.left = `${r.left}px`;
    highlightBox.style.top = `${r.top}px`;
    highlightBox.style.width = `${Math.max(0, r.width)}px`;
    highlightBox.style.height = `${Math.max(0, r.height)}px`;
  }

  function setSelectedElement(el, resetStack = true) {
    if (!el || el.nodeType !== Node.ELEMENT_NODE || el.id === PICKER_HOST_ID) return;
    if (el === document.documentElement || el === document.body) return;
    if (resetStack) childStack = [];
    selectedEl = el;
    const { selector, matchCount } = buildSelector(el);
    currentSelector = selector;
    selPreview.textContent = selector || 'Quá rộng / không an toàn';
    countLabel.textContent = selector ? `Khớp ${matchCount}` : 'Đã khóa';
    btnHide.disabled = !selector;
    btnParent.disabled = !el.parentElement || el.parentElement === document.body || el.parentElement === document.documentElement;
    btnChild.disabled = childStack.length === 0;
    updateHighlight();
  }

  function stepParent() {
    if (!selectedEl || !selectedEl.parentElement || selectedEl.parentElement === document.body) return;
    childStack.push(selectedEl);
    setSelectedElement(selectedEl.parentElement, false);
  }

  function stepChild() {
    if (childStack.length === 0) return;
    const next = childStack.pop();
    if (next && next.isConnected) setSelectedElement(next, false);
  }

  async function commitHide() {
    const sel = currentSelector;
    stopPicker();
    if (!sel) return;
    try {
      const res = await chrome.storage.local.get({ hiddenSelectorsByDomain: {} });
      const map = res.hiddenSelectorsByDomain || {};
      const list = Array.isArray(map[host]) ? map[host] : [];
      if (!list.includes(sel)) {
        list.push(sel);
        map[host] = list.slice(-50);
        await chrome.storage.local.set({ hiddenSelectorsByDomain: map });
      }
    } catch {
      // Ignore storage error
    }
  }

  function onMouseOver(e) {
    if (!pickerActive) return;
    if (e.composedPath().includes(pickerHost) || isPickerNode(e.target)) return;
    setSelectedElement(e.target, true);
  }

  function onPickerClick(e) {
    if (!pickerActive) return;
    if (e.composedPath().includes(pickerHost)) return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    // Preserve explicit parent/child selection made with ArrowUp/ArrowDown or HUD buttons.
    if (!selectedEl) {
      setSelectedElement(e.target, true);
    }
    if (currentSelector) commitHide();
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

  function onWheel(e) {
    if (!pickerActive || !e.altKey) return;
    e.preventDefault();
    if (e.deltaY < 0) stepParent();
    else stepChild();
  }

  function stopPicker() {
    pickerActive = false;
    selectedEl = null;
    childStack = [];
    currentSelector = '';
    if (pickerHost) {
      pickerHost.remove();
      pickerHost = null;
    }
    highlightBox = null;
    selPreview = null;
    countLabel = null;
    btnHide = null;
    btnParent = null;
    btnChild = null;
    document.removeEventListener('mouseover', onMouseOver, true);
    document.removeEventListener('click', onPickerClick, true);
    document.removeEventListener('keydown', onKeyDown, true);
    document.removeEventListener('wheel', onWheel, { capture: true });
    window.removeEventListener('scroll', updateHighlight, true);
    window.removeEventListener('resize', updateHighlight, true);
  }

  function startPicker() {
    if (pickerActive) return;
    pickerActive = true;

    pickerHost = document.createElement('div');
    pickerHost.id = PICKER_HOST_ID;
    const shadow = pickerHost.attachShadow({ mode: 'open' });

    const style = document.createElement('style');
    style.textContent = PICKER_CSS;

    highlightBox = document.createElement('div');
    highlightBox.className = 'box';

    const hud = document.createElement('div');
    hud.className = 'hud';

    selPreview = document.createElement('span');
    selPreview.className = 'sel';
    selPreview.textContent = 'Di chuột vào quảng cáo…';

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

    hud.append(selPreview, countLabel, btnParent, btnChild, btnHide, btnCancel);
    shadow.append(style, highlightBox, hud);
    (document.body || document.documentElement).appendChild(pickerHost);

    document.addEventListener('mouseover', onMouseOver, true);
    document.addEventListener('click', onPickerClick, true);
    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('wheel', onWheel, { capture: true, passive: false });
    window.addEventListener('scroll', updateHighlight, true);
    window.addEventListener('resize', updateHighlight, true);
  }

  chrome.runtime?.onMessage?.addListener((message, _sender, sendResponse) => {
    if (!message || !message.type) return;
    if (message.type === 'START_PICKER') {
      startPicker();
      sendResponse({ ok: true });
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
