/**
 * Контроль доступа (строго Кирилл и Лиза @cherby0) +
 * атмосферный экран загрузки с двумя аватарками, цитатой и точным календарным таймером отношений.
 * Чистые функции экспортируются для Node-тестов (tests/hub.test.js).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LoveGate = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function plural(n, one, few, many) {
    const m10 = n % 10, m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return one;
    if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
    return many;
  }

  /**
   * Точный календарный расчёт «сколько мы вместе» (годы, месяцы, дни, часы, минуты).
   * Для startDate = '2026-09-11' на дату 2027-01-01 возвращает ровно: 3 месяца и 21 день.
   */
  function calcCalendarTogether(dateStr, nowDate) {
    if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
    const [sy, sm, sd] = dateStr.split('-').map(Number);
    const now = nowDate || new Date();
    const start = new Date(sy, sm - 1, sd, 0, 0, 0);
    if (now < start) return { years: 0, months: 0, days: 0, hours: 0, mins: 0, totalDays: 0, headline: '0 дней', sub: '' };

    let years = now.getFullYear() - sy;
    let months = now.getMonth() - (sm - 1);
    let days = now.getDate() - sd;

    if (days < 0) {
      months -= 1;
      // Число дней в предыдущем календарном месяце
      const prevMonthDays = new Date(now.getFullYear(), now.getMonth(), 0).getDate();
      days += prevMonthDays;
    }
    if (months < 0) {
      years -= 1;
      months += 12;
    }

    const totalDays = Math.floor((now.getTime() - start.getTime()) / 86400000);
    const hours = now.getHours();
    const mins = now.getMinutes();

    const parts = [];
    if (years > 0) parts.push(`${years} ${plural(years, 'год', 'года', 'лет')}`);
    if (months > 0) parts.push(`${months} ${plural(months, 'месяц', 'месяца', 'месяцев')}`);
    if (days > 0 || !parts.length) parts.push(`${days} ${plural(days, 'день', 'дня', 'дней')}`);

    const headline = parts.length === 2
      ? `${parts[0]} и ${parts[1]}`
      : parts.join(', ');

    const monthsRu = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
    const since = `с ${sd} ${monthsRu[sm - 1]} ${sy}`;
    const clock = `${String(hours).padStart(2, '0')} ч ${String(mins).padStart(2, '0')} мин`;

    return { years, months, days, hours, mins, totalDays, headline, since, clock };
  }

  /**
   * 5 живых фактов для кликабельного счётчика на главном экране:
   * календарный срок · дни/часы · удары сердца · до следующей месячной даты · до годовщины.
   */
  function calcCounterModes(dateStr, nowDate) {
    const cal = calcCalendarTogether(dateStr, nowDate);
    if (!cal) return [];
    const [sy, sm, sd] = dateStr.split('-').map(Number);
    const now = nowDate || new Date();
    const start = new Date(sy, sm - 1, sd, 0, 0, 0);
    const diffMs = Math.max(0, now.getTime() - start.getTime());
    const totalHours = Math.floor(diffMs / 3600000);
    const totalMins = Math.floor(diffMs / 60000);
    const beatsMillions = ((totalMins * 72) / 1e6).toFixed(1).replace('.', ',');

    // До следующей «маленькой даты» (число sd каждого месяца)
    const todayMid = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    let nextMonth = new Date(now.getFullYear(), now.getMonth(), sd);
    if (nextMonth <= todayMid) nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, sd);
    const daysToMonth = Math.round((nextMonth.getTime() - todayMid.getTime()) / 86400000);
    const nextMonthNum = (nextMonth.getFullYear() - sy) * 12 + (nextMonth.getMonth() - (sm - 1));

    // До следующей годовщины
    let nextAnniv = new Date(now.getFullYear(), sm - 1, sd);
    if (nextAnniv <= todayMid) nextAnniv = new Date(now.getFullYear() + 1, sm - 1, sd);
    const daysToAnniv = Math.round((nextAnniv.getTime() - todayMid.getTime()) / 86400000);
    const annivYears = nextAnniv.getFullYear() - sy;

    const fmtNum = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    return [
      { main: cal.headline, sub: cal.since },
      { main: `${fmtNum(cal.totalDays)} ${plural(cal.totalDays, 'день', 'дня', 'дней')} вместе`, sub: `${fmtNum(totalHours)} ч рядом` },
      { main: `~${beatsMillions} млн ударов сердца`, sub: 'рядом друг с другом' },
      {
        main: `До ${nextMonthNum} ${plural(nextMonthNum, 'месяца', 'месяцев', 'месяцев')} — ${daysToMonth} ${plural(daysToMonth, 'день', 'дня', 'дней')}`,
        sub: `${sd}-го числа`,
      },
      {
        main: `До ${annivYears === 1 ? 'годовщины' : `${annivYears} лет`} — ${daysToAnniv} ${plural(daysToAnniv, 'день', 'дня', 'дней')}`,
        sub: `${sd} сентября`,
      },
    ];
  }

  /**
   * Клиентская проверка доступа (строго 2 человека: Кирилл и Лиза @cherby0).
   * @returns {{ allowed: boolean, role: 'kirill'|'liza'|null, reason?: string }}
   */
  function evaluateAccess({ tgUser, cfgAccess, hasKey, isLocal, roleHint }) {
    const acc = cfgAccess || {};
    const kirillId = Number(acc.kirillId || 0);
    const kirillName = String(acc.kirillUsername || '').replace(/^@/, '').toLowerCase();
    const lizaName = String(acc.lizaUsername || 'cherby0').replace(/^@/, '').toLowerCase();

    // 1. Внутри Telegram: проверяем реального пользователя WebApp
    if (tgUser && (tgUser.id || tgUser.username)) {
      const uid = Number(tgUser.id || 0);
      const uname = String(tgUser.username || '').replace(/^@/, '').toLowerCase();
      if ((kirillId && uid === kirillId) || (kirillName && uname === kirillName)) {
        return { allowed: true, role: 'kirill' };
      }
      if (lizaName && uname === lizaName) {
        return { allowed: true, role: 'liza' };
      }
      return { allowed: false, role: null, reason: 'not_allowed' };
    }

    // 2. Вне Telegram: разрешено только с приватным ключом ?k=... (из бота) или локально (file:// / 127.0.0.1)
    if (hasKey || isLocal) {
      return { allowed: true, role: roleHint === 'kirill' ? 'kirill' : 'liza' };
    }

    return { allowed: false, role: null, reason: 'telegram_only' };
  }

  function showLock(reason) {
    const lock = document.getElementById('lock-screen');
    const hub = document.getElementById('hub');
    const recap = document.getElementById('recap-layer');
    const splash = document.getElementById('splash');
    if (hub) hub.style.display = 'none';
    if (recap) recap.style.display = 'none';
    if (splash) splash.style.display = 'none';
    if (lock) {
      const note = lock.querySelector('.lock-note');
      if (note) {
        note.textContent = reason === 'telegram_only'
          ? 'Открой через Telegram — доступ открыт только для двоих.'
          : 'Это закрытое пространство. Доступ открыт только для двоих.';
      }
      lock.classList.add('show');
      lock.setAttribute('aria-hidden', 'false');
    }
  }

  /** Обновляет рендер обеих аватарок на экране загрузки */
  function applySplashAvatars(avatars, api) {
    const cfg = window.LOVE_CONFIG || {};
    const names = cfg.names || { kirill: 'Кирилл', liza: 'Лиза' };
    for (const role of ['kirill', 'liza']) {
      const el = document.getElementById(`splash-av-${role}`);
      if (!el) continue;
      const ver = avatars && avatars[role];
      const url = typeof ver === 'string' && ver.startsWith('data:')
        ? ver
        : (ver && api && api.avatarUrl ? api.avatarUrl(role, ver) : '');
      const letter = (names[role] || role)[0].toUpperCase();
      if (url) {
        el.innerHTML = `<img src="${url}" alt="${names[role]}" onerror="this.parentNode.innerHTML='<span>${letter}</span>'">`;
      } else {
        el.innerHTML = `<span>${letter}</span>`;
      }
    }
  }

  /** Показывает атмосферный загрузочный экран с двумя аватарками, цитатой и точным сроком отношений */
  function runSplash(cfg, opts) {
    const splash = document.getElementById('splash');
    if (!splash) return;
    const options = opts || {};
    const startDate = options.startDate || cfg.startDate || '2026-09-11';
    const cal = calcCalendarTogether(startDate);
    const quotes = cfg.quotes || [];
    const dayIdx = Math.floor(Date.now() / 86400000);
    const q = quotes.length ? quotes[dayIdx % quotes.length] : null;

    const durEl = document.getElementById('splash-duration');
    const sinceEl = document.getElementById('splash-since');
    const qOrig = document.getElementById('splash-q-orig');
    const qRu = document.getElementById('splash-q-ru');
    const qAuth = document.getElementById('splash-q-auth');

    if (durEl && cal) durEl.textContent = cal.headline;
    if (sinceEl && cal) sinceEl.textContent = `вместе ${cal.since} · ${cal.clock}`;
    if (q) {
      if (qOrig) qOrig.textContent = `«${q.original}»`;
      if (qRu) qRu.textContent = q.ru;
      if (qAuth) qAuth.textContent = `— ${q.author}`;
    }

    applySplashAvatars(options.avatars || {}, window.LoveApi);

    // Если открыт режим мгновенного скриншота (?splash=1&pause=1) — оставляем экран открытым
    splash.classList.remove('out');
    splash.classList.add('show');
    splash.setAttribute('aria-hidden', 'false');

    if (options.hold) {
      splash.classList.add('ready');
      return;
    }

    requestAnimationFrame(() => splash.classList.add('ready'));

    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      splash.classList.add('out');
      splash.setAttribute('aria-hidden', 'true');
      setTimeout(() => { splash.classList.remove('show', 'ready', 'out'); }, 650);
    };

    const timer = setTimeout(close, options.durationMs || 3400);
    splash.addEventListener('click', () => { clearTimeout(timer); close(); }, { once: true });
  }

  return { calcCalendarTogether, calcCounterModes, evaluateAccess, showLock, runSplash, applySplashAvatars, plural };
});
