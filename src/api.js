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

  function avatarUrl(role, ver) {
    if (!apiBase || !ver) return '';
    const q = new URLSearchParams();
    if (apiKey) q.set('k', apiKey);
    q.set('v', String(ver));
    return `${apiBase}/api/avatar/${role}?${q.toString()}`;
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
    fetchState,
    sendEvent,
    flushQueue,
  };
})(window);
