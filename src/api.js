/**
 * Клиент защищённого API пространства для двоих.
 * Поддерживает проверку доступа (403 -> блокировка), отдачу аватарок и синхронизацию состояния.
 */
(function (root) {
  'use strict';

  const KEY_API = 'liza_api_url_v1';
  const KEY_SECRET = 'liza_api_key_v1';
  const KEY_QUEUE = 'liza_pending_events_v1';

  const params = new URLSearchParams(location.search);
  let apiBase = (params.get('api') || '').trim().replace(/\/+$/, '');
  let apiKey = (params.get('k') || '').trim();
  const roleOverride = (params.get('as') || '').trim();

  // Декодируем живой API из Telegram Direct Link / Main Mini App (?startapp=s1_<base64url>)
  function decodeStartParam(raw) {
    if (!raw || !raw.startsWith('s1_')) return;
    try {
      const b64 = raw.slice(3).replace(/-/g, '+').replace(/_/g, '/');
      const pad = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
      const decoded = atob(pad);
      const sep = decoded.indexOf('|');
      const u = (sep >= 0 ? decoded.slice(0, sep) : decoded).trim().replace(/\/+$/, '');
      const k = (sep >= 0 ? decoded.slice(sep + 1) : '').trim();
      if (u.startsWith('https://') && !apiBase) apiBase = u;
      if (k && !apiKey) apiKey = k;
    } catch (e) { /* noop */ }
  }

  const tgInitStart = (window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.initDataUnsafe && window.Telegram.WebApp.initDataUnsafe.start_param) || '';
  decodeStartParam(params.get('tgWebAppStartParam') || tgInitStart || '');

  if (!apiBase && location.protocol.startsWith('http') && !location.hostname.endsWith('github.io')) {
    apiBase = location.origin;
  }

  try {
    if (apiBase) localStorage.setItem(KEY_API, apiBase);
    else apiBase = localStorage.getItem(KEY_API) || '';
    if (apiKey) localStorage.setItem(KEY_SECRET, apiKey);
    else apiKey = localStorage.getItem(KEY_SECRET) || '';
  } catch (e) { /* noop */ }

  function getTgContext() {
    const tg = window.Telegram && window.Telegram.WebApp;
    const user = tg && tg.initDataUnsafe && tg.initDataUnsafe.user;
    return {
      initData: (tg && tg.initData) || '',
      user: user || null,
      userId: user ? user.id : null,
      userName: user ? [user.first_name, user.last_name].filter(Boolean).join(' ') : '',
    };
  }

  function buildHeaders() {
    const h = { 'Content-Type': 'application/json' };
    if (apiKey) h['X-Api-Key'] = apiKey;
    const { initData } = getTgContext();
    if (initData) h['X-Telegram-Init-Data'] = initData;
    return h;
  }

  function authQuery(extra) {
    const q = new URLSearchParams(extra || {});
    if (apiKey) q.set('k', apiKey);
    const { initData } = getTgContext();
    if (!apiKey && initData) q.set('init_data', initData);
    if (roleOverride) q.set('as', roleOverride);
    return q.toString();
  }

  function avatarUrl(role, ver) {
    if (!apiBase || !ver) return '';
    return `${apiBase}/api/avatar/${role}?${authQuery({ v: String(ver) })}`;
  }

  function trackStreamUrl(id) {
    if (!apiBase || !id) return '';
    return `${apiBase}/api/music/stream/${id}?${authQuery()}`;
  }

  function trackDownloadUrl(id) {
    if (!apiBase || !id) return '';
    return `${apiBase}/api/music/download/${id}?${authQuery()}`;
  }

  function vkPreviewUrl(vkId) {
    if (!apiBase || !vkId) return '';
    return `${apiBase}/api/music/vk-preview/${encodeURIComponent(vkId)}?${authQuery()}`;
  }

  function directDownloadUrl(item) {
    if (!apiBase || !item || !item.audio_url) return '';
    const extra = {
      url: item.audio_url,
      artist: item.artist || '',
      title: item.title || 'Трек',
    };
    return `${apiBase}/api/music/direct-download?${authQuery(extra)}`;
  }

  async function fetchLyrics(artist, title, duration) {
    if (!apiBase || !title) return { ok: false, synced: [], plain: '' };
    try {
      const extra = { artist: artist || '', title: title || '' };
      if (duration) extra.duration = String(Math.round(duration));
      const resp = await fetch(`${apiBase}/api/music/lyrics?${authQuery(extra)}`, { headers: buildHeaders() });
      return await resp.json();
    } catch (e) {
      return { ok: false, synced: [], plain: '' };
    }
  }

  async function searchMusic(q, src) {
    if (!apiBase || !q) return { ok: false, items: [] };
    try {
      const resp = await fetch(`${apiBase}/api/music/search?${authQuery({ q, src: src || 'all' })}`, { headers: buildHeaders() });
      return await resp.json();
    } catch (e) {
      return { ok: false, items: [] };
    }
  }

  async function getMusicRecs(trackId, q) {
    if (!apiBase) return { ok: false, items: [] };
    try {
      const extra = {};
      if (trackId) extra.track_id = trackId;
      if (q) extra.q = q;
      const resp = await fetch(`${apiBase}/api/music/recommendations?${authQuery(extra)}`, { headers: buildHeaders() });
      return await resp.json();
    } catch (e) {
      return { ok: false, items: [] };
    }
  }

  async function translate(text, sourceOrDir, target) {
    if (!apiBase || !text) return { ok: false, error: 'offline' };
    const ctx = getTgContext();
    const body = { text, key: apiKey, init_data: ctx.initData, role: roleOverride || undefined };
    if (target) {
      body.source = sourceOrDir || 'auto';
      body.target = target;
    } else {
      body.direction = sourceOrDir || 'ru-fr';
    }
    try {
      const resp = await fetch(`${apiBase}/api/translate`, {
        method: 'POST',
        headers: buildHeaders(),
        body: JSON.stringify(body),
      });
      return await resp.json();
    } catch (e) {
      return { ok: false, error: 'offline' };
    }
  }

  async function askAi(prompt, mode) {
    if (!apiBase || !prompt) return { ok: false, error: 'offline' };
    const ctx = getTgContext();
    try {
      const resp = await fetch(`${apiBase}/api/ai/chat`, {
        method: 'POST',
        headers: buildHeaders(),
        body: JSON.stringify({ prompt, mode: mode || 'chat', key: apiKey, init_data: ctx.initData, role: roleOverride || undefined }),
      });
      return await resp.json();
    } catch (e) {
      return { ok: false, error: 'offline' };
    }
  }

  function readQueue() {
    try { return JSON.parse(localStorage.getItem(KEY_QUEUE) || '[]'); } catch (e) { return []; }
  }
  function writeQueue(q) {
    try { localStorage.setItem(KEY_QUEUE, JSON.stringify(q.slice(-20))); } catch (e) { /* noop */ }
  }

  async function fetchState(dayKey) {
    if (!apiBase) return null;
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 7000);
      const q = new URLSearchParams();
      if (apiKey) q.set('k', apiKey);
      if (dayKey) q.set('day', dayKey);
      if (roleOverride) q.set('as', roleOverride);
      const resp = await fetch(`${apiBase}/api/state?${q.toString()}`, { headers: buildHeaders(), signal: ctrl.signal });
      clearTimeout(timer);
      if (resp.status === 403) return { forbidden: true };
      if (!resp.ok) return null;
      const data = await resp.json();
      if (data && data.ok) {
        flushQueue();
        return data.state;
      }
    } catch (e) { /* офлайн */ }
    return null;
  }

  async function sendEvent(type, payload, { queueIfOffline = false } = {}) {
    if (!apiBase) {
      if (queueIfOffline) {
        const q = readQueue();
        q.push({ type, payload });
        writeQueue(q);
      }
      return { ok: false, offline: true };
    }
    const ctx = getTgContext();
    const body = {
      type,
      payload: payload || {},
      key: apiKey,
      role: roleOverride || undefined,
      init_data: ctx.initData,
      user_id: ctx.userId,
      user_name: ctx.userName,
    };
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 9000);
      const resp = await fetch(`${apiBase}/api/event`, {
        method: 'POST',
        headers: buildHeaders(),
        body: JSON.stringify(body),
        signal: ctrl.signal,
      });
      clearTimeout(timer);
      if (resp.status === 403) return { ok: false, forbidden: true };
      return await resp.json();
    } catch (e) {
      if (queueIfOffline) {
        const q = readQueue();
        q.push({ type, payload });
        writeQueue(q);
      }
      return { ok: false, offline: true };
    }
  }

  async function flushQueue() {
    const q = readQueue();
    if (!q.length || !apiBase) return;
    writeQueue([]);
    const rest = [];
    for (const item of q) {
      const res = await sendEvent(item.type, item.payload);
      if (!res || !res.ok) rest.push(item);
    }
    if (rest.length) writeQueue(rest);
  }

  root.LoveApi = {
    isConfigured: () => Boolean(apiBase),
    hasKey: () => Boolean(apiKey),
    avatarUrl,
    trackStreamUrl,
    trackDownloadUrl,
    directDownloadUrl,
    vkPreviewUrl,
    searchMusic,
    getMusicRecs,
    fetchLyrics,
    translate,
    askAi,
    fetchState,
    sendEvent,
    flushQueue,
  };
})(window);
