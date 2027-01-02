(() => {
  'use strict';
  if (window.__CWSL_YT_LOADED__) return;
  window.__CWSL_YT_LOADED__ = true;

  const YT_ATTR = 'cwslYt';
  const AD_INDICATOR_SELECTOR = [
    '.ytp-ad-player-overlay',
    '.ytp-ad-player-overlay-layout',
    '.ytp-ad-simple-ad-badge',
    '.ytp-ad-preview-container',
    '.ytp-skip-ad-button',
    '.ytp-ad-skip-button',
    '.ytp-ad-skip-button-modern',
  ].join(',');
  const SKIP_BUTTON_SELECTOR = [
    'button.ytp-skip-ad-button',
    'button.ytp-ad-skip-button',
    'button.ytp-ad-skip-button-modern',
    '.ytp-skip-ad-button',
    '.ytp-ad-skip-button-slot button',
    'button[id^="skip-button"]',
  ].join(',');
  const CLOSE_OVERLAY_SELECTOR = '.ytp-ad-overlay-close-button';
  const AD_POLL_MS = 120;
  const REPORT_DEBOUNCE_MS = 1500;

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

  function isDomainWhitelisted(targetCleanHost, list) {
    if (!targetCleanHost || !Array.isArray(list) || list.length === 0) return false;
    return list.some((raw) => {
      const d = sanitizeDomain(raw);
      return Boolean(d && (targetCleanHost === d || targetCleanHost.endsWith(`.${d}`)));
    });
  }

  function isVisible(el) {
    if (!el || !el.isConnected) return false;
    if (el.offsetParent !== null) return true;
    const rect = el.getBoundingClientRect?.();
    return Boolean(rect && rect.width > 0 && rect.height > 0);
  }

  const rawHost = (location.hostname || '').toLowerCase().replace(/^www\./, '').replace(/\.$/, '');
  const cleanHost = sanitizeDomain(rawHost) || rawHost;

  let active = false;
  let playerEl = null;
  let videoEl = null;
  let playerObserver = null;
  let bodyFinderObserver = null;
  let adPollTimer = null;
  let lastReportedAt = 0;
  let lastPrunedCountAt = 0;
  let lastCountedPruneKey = '';
  let lastShortsCheckAt = 0;
  let shortsCheckTimer = null;
  let shortsObserver = null;
  const skippedShortNodes = new WeakMap();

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

  const adSession = {
    active: false,
    wasMuted: false,
    prevRate: 1,
    seekCount: 0,
    videoRef: null,
  };

  function getPlayer() {
    if (playerEl && playerEl.isConnected) return playerEl;
    return document.querySelector('#movie_player.html5-video-player, .html5-video-player');
  }

  function getVideo(player) {
    if (!player) return null;
    if (videoEl && videoEl.isConnected && player.contains(videoEl)) return videoEl;
    return player.querySelector('video.html5-main-video, video');
  }

  function reportSkippedAd() {
    const now = Date.now();
    if (now - lastReportedAt < REPORT_DEBOUNCE_MS) return;
    lastReportedAt = now;
    try {
      const p = chrome?.runtime?.sendMessage?.({ type: 'YT_AD_SKIPPED' });
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {
      // Ignore context invalidation after reload
    }
  }

  function isPlayerShowingAd(player) {
    if (!player) return false;
    if (player.classList.contains('ad-showing') || player.classList.contains('ad-interrupting')) {
      return true;
    }
    const indicators = player.querySelectorAll(AD_INDICATOR_SELECTOR);
    for (const el of indicators) {
      if (isVisible(el)) return true;
    }
    return false;
  }

  function stopAdPoll() {
    if (adPollTimer) {
      clearInterval(adPollTimer);
      adPollTimer = null;
    }
  }

  function restoreVideoState(video) {
    const target = video || adSession.videoRef;
    if (target && target.isConnected) {
      try {
        target.muted = adSession.wasMuted;
      } catch {
        // Ignore read-only media errors
      }
      try {
        target.playbackRate = adSession.prevRate;
      } catch {
        // Ignore unsupported playbackRate errors
      }
    }
  }

  function endAdSession(video, shouldCount) {
    stopAdPoll();
    if (!adSession.active) return;
    restoreVideoState(video);
    adSession.active = false;
    adSession.seekCount = 0;
    adSession.videoRef = null;
    if (shouldCount && Date.now() - lastPrunedCountAt >= 4000) {
      reportSkippedAd();
    }
  }

  function clickSkipAndClose(player) {
    const skipBtns = player.querySelectorAll(SKIP_BUTTON_SELECTOR);
    for (const btn of skipBtns) {
      if (isVisible(btn)) {
        try {
          btn.click();
          return true;
        } catch {
          // Ignore click error
        }
      }
    }
    const closeBtns = player.querySelectorAll(CLOSE_OVERLAY_SELECTOR);
    for (const btn of closeBtns) {
      if (isVisible(btn)) {
        try {
          btn.click();
        } catch {
          // Ignore click error
        }
      }
    }
    return false;
  }

  function handleAdTick() {
    if (!active) {
      endAdSession(null, false);
      return;
    }
    const player = getPlayer();
    if (!player) {
      endAdSession(null, false);
      return;
    }
    const video = getVideo(player);
    if (!isPlayerShowingAd(player)) {
      endAdSession(video, true);
      return;
    }

    if (!adSession.active) {
      const currentRate = video && Number.isFinite(video.playbackRate) ? video.playbackRate : 1;
      adSession.active = true;
      adSession.wasMuted = Boolean(video?.muted);
      adSession.prevRate = currentRate >= 0.25 && currentRate <= 4 ? currentRate : 1;
      adSession.seekCount = 0;
      adSession.videoRef = video || null;
    } else if (video && !adSession.videoRef) {
      adSession.videoRef = video;
    }

    if (video) {
      try {
        video.muted = true;
      } catch {
        // Ignore
      }
      try {
        video.playbackRate = 16;
      } catch {
        // Ignore browsers capping playbackRate
      }
      if (
        adSession.seekCount < 3 &&
        Number.isFinite(video.duration) &&
        video.duration > 0.5 &&
        video.duration < 600 &&
        video.currentTime < video.duration - 0.15
      ) {
        try {
          video.currentTime = Math.max(video.currentTime, video.duration - 0.1);
          adSession.seekCount += 1;
        } catch {
          // Ignore seek errors on live/unbuffered streams
        }
      }
    }

    clickSkipAndClose(player);

    if (!adPollTimer) {
      adPollTimer = setInterval(handleAdTick, AD_POLL_MS);
    }
  }

  function checkShortsAd() {
    if (!active || !location.pathname.startsWith('/shorts')) return;
    const now = Date.now();
    if (now - lastShortsCheckAt < 300) return;
    lastShortsCheckAt = now;

    const reel = document.querySelector('ytd-reel-video-renderer[is-active]');
    if (!reel) return;
    const adSlot = reel.querySelector('ytd-ad-slot-renderer, ad-slot-renderer');
    if (!adSlot) return;

    const prevSkipAt = skippedShortNodes.get(reel) || 0;
    if (now - prevSkipAt < REPORT_DEBOUNCE_MS) return;
    skippedShortNodes.set(reel, now);

    const nextBtn = document.querySelector('#navigation-button-down button, ytd-shorts-player-controls button[aria-label*="Next"]');
    if (nextBtn) {
      try {
        nextBtn.click();
        reportSkippedAd();
      } catch {
        // Ignore
      }
    }
  }

  function scheduleShortsCheck() {
    if (!active || !location.pathname.startsWith('/shorts') || shortsCheckTimer) return;
    shortsCheckTimer = setTimeout(() => {
      shortsCheckTimer = null;
      checkShortsAd();
    }, 200);
  }

  function onVideoEvent() {
    if (active) handleAdTick();
  }

  function attachVideoListeners(player) {
    const v = getVideo(player);
    if (v === videoEl) return;
    if (videoEl) {
      videoEl.removeEventListener('loadedmetadata', onVideoEvent);
      videoEl.removeEventListener('play', onVideoEvent);
    }
    videoEl = v;
    if (videoEl) {
      videoEl.addEventListener('loadedmetadata', onVideoEvent);
      videoEl.addEventListener('play', onVideoEvent);
    }
  }

  function detachPlayer() {
    if (playerObserver) {
      playerObserver.disconnect();
      playerObserver = null;
    }
    if (videoEl) {
      videoEl.removeEventListener('loadedmetadata', onVideoEvent);
      videoEl.removeEventListener('play', onVideoEvent);
      videoEl = null;
    }
    playerEl = null;
  }

  function attachPlayer(player) {
    if (!player || player === playerEl) return;
    detachPlayer();
    playerEl = player;
    attachVideoListeners(player);

    playerObserver = new MutationObserver(() => {
      if (!active) return;
      attachVideoListeners(player);
      handleAdTick();
    });
    playerObserver.observe(player, {
      attributes: true,
      attributeFilter: ['class'],
      childList: true,
      subtree: false,
    });
    handleAdTick();
  }

  function stopBodyFinder() {
    if (bodyFinderObserver) {
      bodyFinderObserver.disconnect();
      bodyFinderObserver = null;
    }
  }

  function stopShortsObserver() {
    if (shortsObserver) {
      shortsObserver.disconnect();
      shortsObserver = null;
    }
    if (shortsCheckTimer) {
      clearTimeout(shortsCheckTimer);
      shortsCheckTimer = null;
    }
  }

  function ensureShortsObserver() {
    if (!active || !location.pathname.startsWith('/shorts')) {
      stopShortsObserver();
      return;
    }
    checkShortsAd();
    if (shortsObserver) return;
    const target = document.querySelector('ytd-shorts') || document.body;
    if (!target) return;
    shortsObserver = new MutationObserver(() => scheduleShortsCheck());
    shortsObserver.observe(target, {
      attributes: true,
      attributeFilter: ['is-active'],
      childList: true,
      subtree: true,
    });
  }

  function findAndAttachPlayer() {
    if (!active) return;
    const player = getPlayer();
    if (player) {
      stopBodyFinder();
      attachPlayer(player);
      return;
    }
    if (bodyFinderObserver || !document.body) return;
    bodyFinderObserver = new MutationObserver(() => {
      if (!active) {
        stopBodyFinder();
        return;
      }
      const found = getPlayer();
      if (found) {
        stopBodyFinder();
        attachPlayer(found);
      }
    });
    bodyFinderObserver.observe(document.body, { childList: true, subtree: true });
  }

  function onNavigate() {
    if (!active) return;
    findAndAttachPlayer();
    handleAdTick();
    ensureShortsObserver();
  }

  function setMainWorldFlag(on) {
    if (document.documentElement) {
      document.documentElement.dataset[YT_ATTR] = on ? '1' : '0';
    }
    try {
      sessionStorage.setItem('__cwsl_yt_on', on ? '1' : '0');
    } catch {
      // Ignore restricted sessionStorage
    }
  }

  function onPrunedEvent(e) {
    if (!active) return;
    const vid = typeof e?.detail?.videoId === 'string' ? e.detail.videoId : '';
    const pageVid = getActivePageVideoId();
    if (!vid || !pageVid || vid !== pageVid) return;
    const watchKey = `${location.pathname}:${pageVid}`;
    if (watchKey === lastCountedPruneKey) return;
    lastCountedPruneKey = watchKey;
    lastPrunedCountAt = Date.now();
    reportSkippedAd();
  }

  function enableShield() {
    setMainWorldFlag(true);
    if (active) {
      findAndAttachPlayer();
      ensureShortsObserver();
      return;
    }
    active = true;
    findAndAttachPlayer();
    ensureShortsObserver();
    window.addEventListener('cwsl-yt-pruned', onPrunedEvent);
    document.addEventListener('yt-navigate-finish', onNavigate);
    document.addEventListener('DOMContentLoaded', onNavigate, { once: true });
  }

  function disableShield() {
    active = false;
    lastCountedPruneKey = '';
    endAdSession(null, false);
    stopAdPoll();
    stopBodyFinder();
    stopShortsObserver();
    detachPlayer();
    window.removeEventListener('cwsl-yt-pruned', onPrunedEvent);
    document.removeEventListener('yt-navigate-finish', onNavigate);
    setMainWorldFlag(false);
  }

  function applyState(state) {
    const enabled =
      Boolean(state.globalEnabled) &&
      Boolean(state.youtubeAdShield) &&
      !isDomainWhitelisted(cleanHost, state.whitelistedDomains);
    if (enabled) enableShield();
    else disableShield();
  }

  async function loadAndApply() {
    if (!chrome?.storage?.local) return;
    try {
      const state = await chrome.storage.local.get({
        globalEnabled: true,
        youtubeAdShield: true,
        whitelistedDomains: [],
      });
      applyState(state);
    } catch {
      // Ignore context invalidation after reload
    }
  }

  chrome.storage?.onChanged?.addListener((changes, areaName) => {
    if (areaName !== 'local') return;
    if (changes.globalEnabled || changes.youtubeAdShield || changes.whitelistedDomains) {
      loadAndApply();
    }
  });

  // Note: on a brand-new YouTube tab, MAIN-world youtube-main.js runs synchronously at document_start
  // before this async storage read completes; toggling/whitelisting syncs data-cwsl-yt and sessionStorage for reloads.
  loadAndApply();
})();
