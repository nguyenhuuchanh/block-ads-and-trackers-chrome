'use strict';

const STATIC_ADS_RULESET = 'ruleset_ads_trackers';
const STATIC_CLEANER_RULESET = 'ruleset_url_cleaner';
const WHITELIST_RULE_OFFSET = 10000;
const CUSTOM_BLOCK_RULE_OFFSET = 20000;
const MAX_WHITELIST_DOMAINS = 500;
const MAX_CUSTOM_DOMAINS = 200;

const DEFAULT_STATE = {
  globalEnabled: true,
  stripTracking: true,
  whitelistedDomains: [],
  customBlockedDomains: [],
  hiddenSelectorsByDomain: {},
};

const BLOCK_RESOURCE_TYPES = [
  'main_frame',
  'script',
  'stylesheet',
  'image',
  'xmlhttprequest',
  'sub_frame',
  'ping',
  'media',
  'other',
];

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

function isDomainWhitelisted(host, list) {
  const cleanHost = sanitizeDomain(host);
  if (!cleanHost || !Array.isArray(list) || list.length === 0) return false;
  return list.some((raw) => {
    const d = sanitizeDomain(raw);
    return Boolean(d && (cleanHost === d || cleanHost.endsWith(`.${d}`)));
  });
}

function buildDynamicRules(whitelistedDomains, customBlockedDomains, globalEnabled) {
  const rules = [];
  if (!globalEnabled) return rules;

  const wlSeen = new Set();
  const wl = Array.isArray(whitelistedDomains) ? whitelistedDomains : [];
  for (const raw of wl) {
    if (wlSeen.size >= MAX_WHITELIST_DOMAINS) break;
    const domain = sanitizeDomain(raw);
    if (!domain || wlSeen.has(domain)) continue;
    wlSeen.add(domain);
    rules.push({
      id: WHITELIST_RULE_OFFSET + wlSeen.size,
      priority: 100,
      action: { type: 'allowAllRequests' },
      condition: {
        requestDomains: [domain],
        resourceTypes: ['main_frame', 'sub_frame'],
      },
    });
  }

  const customSeen = new Set();
  const custom = Array.isArray(customBlockedDomains) ? customBlockedDomains : [];
  for (const raw of custom) {
    if (customSeen.size >= MAX_CUSTOM_DOMAINS) break;
    const domain = sanitizeDomain(raw);
    if (!domain || customSeen.has(domain)) continue;
    customSeen.add(domain);
    rules.push({
      id: CUSTOM_BLOCK_RULE_OFFSET + customSeen.size,
      priority: 10,
      action: { type: 'block' },
      condition: {
        requestDomains: [domain],
        resourceTypes: BLOCK_RESOURCE_TYPES,
      },
    });
  }

  return rules;
}

let syncRunning = false;
let syncPending = false;

async function syncAllRules() {
  const state = await chrome.storage.local.get(DEFAULT_STATE);
  const globalEnabled = Boolean(state.globalEnabled);
  const stripTracking = Boolean(state.stripTracking);
  const whitelisted = Array.isArray(state.whitelistedDomains) ? state.whitelistedDomains : [];
  const customBlocked = Array.isArray(state.customBlockedDomains) ? state.customBlockedDomains : [];

  const enableRulesetIds = [];
  const disableRulesetIds = [];
  if (globalEnabled) {
    enableRulesetIds.push(STATIC_ADS_RULESET);
    if (stripTracking) enableRulesetIds.push(STATIC_CLEANER_RULESET);
    else disableRulesetIds.push(STATIC_CLEANER_RULESET);
  } else {
    disableRulesetIds.push(STATIC_ADS_RULESET, STATIC_CLEANER_RULESET);
  }

  await chrome.declarativeNetRequest.updateEnabledRulesets({
    enableRulesetIds,
    disableRulesetIds,
  });

  const existing = await chrome.declarativeNetRequest.getDynamicRules();
  const removeRuleIds = existing.map((r) => r.id);
  const addRules = buildDynamicRules(whitelisted, customBlocked, globalEnabled);

  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds,
    addRules,
  });

  await updateActiveTabBadge(state);
}

async function queueSync() {
  if (syncRunning) {
    syncPending = true;
    return;
  }
  syncRunning = true;
  try {
    do {
      syncPending = false;
      try {
        await syncAllRules();
      } catch (err) {
        console.warn('[CleanWeb] syncAllRules error:', err);
      }
    } while (syncPending);
  } finally {
    syncRunning = false;
  }
}

async function updateBadgeForTab(tab, cachedState = null, hostHint = '') {
  if (!tab?.id || typeof chrome === 'undefined' || !chrome.action?.setBadgeText) return;
  try {
    const state = cachedState || (await chrome.storage.local.get(DEFAULT_STATE));
    if (!state.globalEnabled) {
      await chrome.action.setBadgeText({ tabId: tab.id, text: 'OFF' });
      await chrome.action.setBadgeBackgroundColor({ tabId: tab.id, color: '#64748b' });
      return;
    }
    let host = sanitizeDomain(hostHint);
    if (!host && tab.url && /^https?:/.test(tab.url)) {
      try {
        host = new URL(tab.url).hostname.toLowerCase().replace(/^www\./, '');
      } catch {
        host = '';
      }
    }
    const whitelisted = isDomainWhitelisted(host, state.whitelistedDomains);
    if (whitelisted) {
      await chrome.action.setBadgeText({ tabId: tab.id, text: 'WL' });
      await chrome.action.setBadgeBackgroundColor({ tabId: tab.id, color: '#ca8a04' });
    } else {
      await chrome.action.setBadgeText({ tabId: tab.id, text: '' });
    }
  } catch {
    // Ignore closed or restricted tabs
  }
}

async function updateActiveTabBadge(cachedState = null) {
  if (typeof chrome === 'undefined' || !chrome.tabs?.query) return;
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab) await updateBadgeForTab(tab, cachedState);
  } catch {
    // Ignore
  }
}

if (typeof chrome !== 'undefined' && chrome.runtime?.onInstalled) {
  chrome.runtime.onInstalled.addListener(() => {
    queueSync();
  });

  chrome.runtime.onStartup.addListener(() => {
    queueSync();
  });

  chrome.storage?.onChanged?.addListener((changes, areaName) => {
    if (areaName !== 'local') return;
    if (
      changes.globalEnabled ||
      changes.stripTracking ||
      changes.whitelistedDomains ||
      changes.customBlockedDomains
    ) {
      queueSync();
    }
  });

  chrome.tabs?.onActivated?.addListener(async ({ tabId }) => {
    try {
      const tab = await chrome.tabs.get(tabId);
      await updateBadgeForTab(tab);
    } catch {
      // Ignore
    }
  });

  chrome.tabs?.onUpdated?.addListener(async (_tabId, changeInfo, tab) => {
    if (changeInfo.status === 'complete' || changeInfo.url) {
      await updateBadgeForTab(tab);
    }
  });

  chrome.commands?.onCommand?.addListener(async (command) => {
    if (command !== 'start-element-picker') return;
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab?.id) {
        await chrome.tabs.sendMessage(tab.id, { type: 'START_PICKER' });
      }
    } catch {
      // Ignore restricted pages
    }
  });

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!message || !message.type) return;

    if (message.type === 'ADD_CUSTOM_DOMAIN') {
      if (sender?.tab) {
        sendResponse({ ok: false, error: 'Unauthorized sender' });
        return;
      }
      (async () => {
        const domain = sanitizeDomain(message.domain);
        if (!domain) {
          sendResponse({ ok: false, error: 'Tên miền không hợp lệ (ví dụ: ads.example.com).' });
          return;
        }
        try {
          const state = await chrome.storage.local.get(DEFAULT_STATE);
          const list = Array.isArray(state.customBlockedDomains) ? state.customBlockedDomains : [];
          const nextList = list.includes(domain)
            ? list.slice(0, MAX_CUSTOM_DOMAINS)
            : [domain, ...list].slice(0, MAX_CUSTOM_DOMAINS);
          const wl = Array.isArray(state.whitelistedDomains) ? state.whitelistedDomains : [];
          const nextWl = wl.filter((d) => sanitizeDomain(d) !== domain);
          const patch = {};
          if (!list.includes(domain)) patch.customBlockedDomains = nextList;
          if (nextWl.length !== wl.length) patch.whitelistedDomains = nextWl;
          if (Object.keys(patch).length > 0) {
            await chrome.storage.local.set(patch);
          }
          sendResponse({ ok: true, domain, list: nextList, whitelistedDomains: nextWl });
        } catch (err) {
          sendResponse({ ok: false, error: err?.message || 'Không lưu được tên miền.' });
        }
      })();
      return true;
    }

    if (message.type === 'REFRESH_BADGE') {
      (async () => {
        if (sender?.tab) await updateBadgeForTab(sender.tab, null, message.host || '');
        else await updateActiveTabBadge();
        sendResponse({ ok: true });
      })();
      return true;
    }
  });
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    sanitizeDomain,
    isDomainWhitelisted,
    buildDynamicRules,
    WHITELIST_RULE_OFFSET,
    CUSTOM_BLOCK_RULE_OFFSET,
    MAX_WHITELIST_DOMAINS,
  };
}
