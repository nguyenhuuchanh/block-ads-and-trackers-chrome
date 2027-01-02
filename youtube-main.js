(() => {
  'use strict';
  if (window.__CWSL_YT_MAIN__) return;
  window.__CWSL_YT_MAIN__ = true;

  const AD_KEYS = new Set([
    'adPlacements',
    'playerAds',
    'adSlots',
    'adBreakHeartbeatParams',
  ]);
  const VIDEO_AD_ARRAY_KEYS = new Set(['adPlacements', 'playerAds']);
  const MAX_DEPTH = 8;
  const MAX_VISITED = 2500;
  let lastCountedWatchKey = '';

  function getActivePageVideoId() {
    try {
      const p = location.pathname || '';
      if (p === '/watch') {
        return new URLSearchParams(location.search).get('v') || '';
      }
      if (p.startsWith('/shorts/')) {
        return p.slice('/shorts/'.length).split(/[/?#]/)[0] || '';
      }
    } catch {
      // Ignore URL parse errors
    }
    return '';
  }

  function isEnabled() {
    try {
      if (document.documentElement?.dataset?.cwslYt === '0') return false;
    } catch {
      // Ignore DOM read errors
    }
    try {
      if (sessionStorage.getItem('__cwsl_yt_on') === '0') return false;
    } catch {
      // Ignore restricted sessionStorage
    }
    return true;
  }

  function emitPruned(videoId) {
    try {
      window.dispatchEvent(new CustomEvent('cwsl-yt-pruned', { detail: { videoId } }));
    } catch {
      // Ignore event dispatch errors
    }
  }

  function pruneAdKeys(root) {
    if (!root || typeof root !== 'object') return { pruned: false, matchedRealAdVideoId: '' };
    let pruned = false;
    let matchedRealAdVideoId = '';
    let visitedCount = 0;
    const seen = new WeakSet();
    const stack = [{ node: root, depth: 0 }];

    while (stack.length > 0 && visitedCount < MAX_VISITED) {
      const { node, depth } = stack.pop();
      if (!node || typeof node !== 'object' || seen.has(node)) continue;
      seen.add(node);
      visitedCount += 1;

      if (Array.isArray(node)) {
        if (depth < MAX_DEPTH) {
          for (let i = 0; i < node.length && i < 64; i++) {
            const item = node[i];
            if (item && typeof item === 'object') {
              stack.push({ node: item, depth: depth + 1 });
            }
          }
        }
        continue;
      }

      const nodeVideoId =
        typeof node.videoDetails?.videoId === 'string' ? node.videoDetails.videoId : '';
      const isRealPlayerResponse =
        Boolean(nodeVideoId) && Boolean(node.streamingData && typeof node.streamingData === 'object');
      let nodeClearedVideoAdArray = false;

      for (const key of AD_KEYS) {
        if (Object.prototype.hasOwnProperty.call(node, key)) {
          try {
            const val = node[key];
            if (Array.isArray(val)) {
              if (val.length > 0) {
                node[key] = [];
                pruned = true;
                if (VIDEO_AD_ARRAY_KEYS.has(key)) {
                  nodeClearedVideoAdArray = true;
                }
              }
            } else if (val !== undefined && val !== null) {
              delete node[key];
              pruned = true;
            }
          } catch {
            // Frozen/non-configurable property — continue pruning sibling keys
          }
        }
      }

      if (isRealPlayerResponse && nodeClearedVideoAdArray && !matchedRealAdVideoId) {
        matchedRealAdVideoId = nodeVideoId;
      }

      if (depth < MAX_DEPTH) {
        for (const k of ['playerResponse', 'response', 'onResponseReceivedActions', 'contents']) {
          const child = node[k];
          if (child && typeof child === 'object') {
            stack.push({ node: child, depth: depth + 1 });
          }
        }
      }
    }

    return { pruned, matchedRealAdVideoId };
  }

  function hasQuickAdHint(obj) {
    if (!obj || typeof obj !== 'object') return false;
    if (
      'adPlacements' in obj ||
      'playerAds' in obj ||
      'adSlots' in obj ||
      'adBreakHeartbeatParams' in obj ||
      'playerResponse' in obj
    ) {
      return true;
    }
    if (Array.isArray(obj)) {
      for (let i = 0; i < obj.length && i < 8; i++) {
        const it = obj[i];
        if (
          it &&
          typeof it === 'object' &&
          ('playerResponse' in it || 'adPlacements' in it || 'playerAds' in it || 'adSlots' in it)
        ) {
          return true;
        }
      }
    }
    return false;
  }

  function sanitizeObject(obj) {
    try {
      if (!isEnabled() || !hasQuickAdHint(obj)) return obj;
      const res = pruneAdKeys(obj);
      if (res.pruned && res.matchedRealAdVideoId) {
        const activeVid = getActivePageVideoId();
        if (activeVid && res.matchedRealAdVideoId === activeVid) {
          const watchKey = `${location.pathname}:${activeVid}`;
          if (watchKey !== lastCountedWatchKey) {
            lastCountedWatchKey = watchKey;
            emitPruned(activeVid);
          }
        }
      }
    } catch {
      // Never break YouTube player
    }
    return obj;
  }

  // 1. Intercept window.ytInitialPlayerResponse when configurable
  try {
    const desc = Object.getOwnPropertyDescriptor(window, 'ytInitialPlayerResponse');
    if (!desc || desc.configurable) {
      let current = desc && 'value' in desc ? sanitizeObject(desc.value) : undefined;
      Object.defineProperty(window, 'ytInitialPlayerResponse', {
        configurable: true,
        enumerable: true,
        get() {
          return current;
        },
        set(val) {
          current = sanitizeObject(val);
        },
      });
    }
  } catch {
    // Ignore non-configurable environments
  }

  // 2. Intercept Response.prototype.json()
  try {
    if (typeof Response !== 'undefined' && typeof Response.prototype?.json === 'function') {
      const origJson = Response.prototype.json;
      Response.prototype.json = function (...args) {
        const p = origJson.apply(this, args);
        if (!p || typeof p.then !== 'function') return p;
        return p.then((data) => sanitizeObject(data));
      };
    }
  } catch {
    // Ignore
  }

  // 3. Intercept JSON.parse with ultra-cheap top-level key guard
  try {
    if (typeof JSON !== 'undefined' && typeof JSON.parse === 'function') {
      const origParse = JSON.parse;
      JSON.parse = function (...args) {
        const data = origParse.apply(this, args);
        return sanitizeObject(data);
      };
    }
  } catch {
    // Ignore
  }
})();
