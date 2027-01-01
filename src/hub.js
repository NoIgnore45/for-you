/**
 * Повседневный центр отношений «Наш мир» (4 вкладки: Сегодня · Планы · Моменты · Уют).
 * Только то, что приятно и полезно открывать каждый день;
 * праздничные «🎄 Итоги 2026» со всеми 9 открытками открываются отдельной главой.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LoveHub = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const ST_WISHES = 'liza_wishes_v1';
  const ST_COUPONS = 'liza_coupons_v1';
  const ST_DATES = 'liza_dates_v1';
  const ST_MEMORIES = 'liza_memories_v1';
  const ST_HUGS = 'liza_hugs_v1';
  const ST_FRENCH = 'liza_french_v1';
  const ST_GENSHIN = 'liza_genshin_v1';

  let activeApplier = null;

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function readStore(key, fallback) {
    try {
      const raw = window.localStorage && window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function writeStore(key, val) {
    try {
      if (window.localStorage) window.localStorage.setItem(key, JSON.stringify(val));
    } catch (e) { /* noop */ }
  }

  function getGreeting(hour, name) {
    const n = name || 'Лиза';
    if (hour >= 5 && hour < 12) return `Bonjour, ${n} ☀️`;
    if (hour >= 12 && hour < 18) return `Coucou, mon étoile ✨`;
    if (hour >= 18 && hour < 23) return `Bonsoir, mon cœur 🌙`;
    return `Bonne nuit, ${n} 💫`;
  }

  function plural(n, one, few, many) {
    const m10 = n % 10, m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return one;
    if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
    return many;
  }

  function formatTogether(dateStr, nowDate) {
    if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
    const [y, m, d] = dateStr.split('-').map(Number);
    const start = new Date(y, m - 1, d, 0, 0, 0);
    const now = nowDate || new Date();
    const diffMs = Math.max(0, now.getTime() - start.getTime());
    const days = Math.floor(diffMs / 86400000);
    const hours = Math.floor((diffMs % 86400000) / 3600000);
    const mins = Math.floor((diffMs % 3600000) / 60000);
    return {
      days,
      hours,
      mins,
      label: `${days} ${plural(days, 'день', 'дня', 'дней')} · ${hours} ч · ${mins} мин`,
    };
  }

  function getDailyFrench(items, nowDate) {
    if (!items || !items.length) return null;
    const d = nowDate || new Date();
    const dayNum = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
    return items[Math.abs(dayNum) % items.length];
  }

  function init() {
    const CFG = window.LOVE_CONFIG || {};
    const Cards = window.LoveCards;
    const Api = window.LoveApi;
    const Scene = window.LoveScene;

    const rootEl = document.getElementById('hub');
    const contentEl = document.getElementById('hub-content');
    const navEl = document.getElementById('hub-nav');
    const recapPill = document.getElementById('hub-recap-pill');
    if (!rootEl || !contentEl || !navEl) return;

    const frCard = (CFG.cards || []).find((c) => c.type === 'french') || { items: [] };
    const gCard = (CFG.cards || []).find((c) => c.type === 'genshin') || { items: [] };
    const comfortCard = (CFG.cards || []).find((c) => c.type === 'comfort') || { items: [] };

    const params = new URLSearchParams(location.search);
    const initTab = params.get('tab') || 'home';
    const initSub = params.get('sub') || 'wishes';

    const dailyItem = getDailyFrench(frCard.items);
    const initFrIdx = dailyItem ? Math.max(0, frCard.items.indexOf(dailyItem)) : 0;

    const state = {
      tab: ['home', 'plans', 'moments', 'cozy'].includes(initTab) ? initTab : 'home',
      planSub: ['wishes', 'coupons', 'dates'].includes(initSub) ? initSub : 'wishes',
      adminNote: '',
      startDate: CFG.startDate || '',
      lastMood: null,
      moodReply: '',
      moodNoteDraft: '',
      wishes: readStore(ST_WISHES, []),
      wishDraft: '',
      wishSent: false,
      coupons: readStore(ST_COUPONS, CFG.defaultCoupons || []),
      dates: readStore(ST_DATES, CFG.defaultDates || []),
      dateFormOpen: false,
      dateDraftTitle: '',
      dateDraftDesc: '',
      memories: readStore(ST_MEMORIES, CFG.defaultMemories || []),
      memFormOpen: false,
      memDraftDate: '2027',
      memDraftTitle: '',
      memDraftText: '',
      hugs: Number(readStore(ST_HUGS, 0)) || 0,
      frenchIdx: initFrIdx,
      frenchFavs: readStore(ST_FRENCH, []),
      genshinPulled: readStore(ST_GENSHIN, []),
      genshinLast: null,
      genshinFlash: false,
      comfortIdx: 0,
    };

    function spark(ev, kind, power) {
      if (!Scene || !Scene.burst) return;
      let x = window.innerWidth / 2;
      let y = window.innerHeight / 2;
      if (ev && typeof ev.clientX === 'number' && ev.clientX > 0) {
        x = ev.clientX;
        y = ev.clientY;
      }
      Scene.burst(x, y, kind || 'gold', power || 1);
    }

    function haptic(kind) {
      if (Scene && Scene.haptic) Scene.haptic(kind || 'light');
    }

    function applyServerState(st) {
      if (!st) return;
      if (typeof st.admin_note === 'string') state.adminNote = st.admin_note;
      if (typeof st.start_date === 'string' && st.start_date) state.startDate = st.start_date;
      if (st.last_mood) state.lastMood = st.last_mood;
      if (Array.isArray(st.wishes)) { state.wishes = st.wishes; writeStore(ST_WISHES, st.wishes); }
      if (Array.isArray(st.coupons) && st.coupons.length) { state.coupons = st.coupons; writeStore(ST_COUPONS, st.coupons); }
      if (Array.isArray(st.dates) && st.dates.length) { state.dates = st.dates; writeStore(ST_DATES, st.dates); }
      if (Array.isArray(st.memories) && st.memories.length) { state.memories = st.memories; writeStore(ST_MEMORIES, st.memories); }
      if (typeof st.hugs === 'number' && st.hugs >= state.hugs) { state.hugs = st.hugs; writeStore(ST_HUGS, st.hugs); }
      if (Array.isArray(st.french_favs)) { state.frenchFavs = st.french_favs; writeStore(ST_FRENCH, st.french_favs); }
      if (Array.isArray(st.genshin_pulled)) { state.genshinPulled = st.genshin_pulled; writeStore(ST_GENSHIN, st.genshin_pulled); }
      if (Scene && Scene.applyDeckState) Scene.applyDeckState(st);
      render();
    }
    activeApplier = applyServerState;

    function sendEvent(type, payload, opts) {
      if (!Api) return Promise.resolve(null);
      return Api.sendEvent(type, payload, opts).then((res) => {
        if (res && res.state) applyServerState(res.state);
        return res;
      });
    }

    /* ---------------- 4 повседневные вкладки ---------------- */

    function renderHome() {
      const greeting = getGreeting(new Date().getHours(), CFG.herName);
      const together = formatTogether(state.startDate);
      const noteText = state.adminNote || CFG.defaultNote || '';
      const moods = CFG.moods || [];
      const curMoodId = state.lastMood && state.lastMood.mood_id;

      return `
        <section class="hub-section fade-in">
          <div class="hero-greet">
            <h1 class="greet-title">${esc(greeting)}</h1>
            <div class="together-pill" id="together-counter">
              ${together
                ? `❤️ мы вместе: <b>${esc(together.label)}</b>`
                : '❤️ каждый день с тобой — любимый'}
            </div>
          </div>

          <div class="glass-card note-card">
            <div class="gc-eyebrow">💌 ДЛЯ ТЕБЯ СЕГОДНЯ</div>
            <p class="note-text">${esc(noteText)}</p>
          </div>

          <div class="glass-card mood-card">
            <div class="gc-eyebrow rose">🎭 КАК ТЫ СЕЙЧАС?</div>
            <p class="gc-sub">Выбери своё настроение на сегодня</p>
            <div class="mood-grid">
              ${moods.map((m) => `
                <button type="button" class="mood-chip${curMoodId === m.id ? ' active' : ''}" data-hub="pick-mood" data-id="${esc(m.id)}">
                  <span class="mc-ico">${esc(m.icon)}</span>
                  <span class="mc-lbl">${esc(m.label)}</span>
                </button>
              `).join('')}
            </div>
            <input type="text" class="hub-input compact" data-bind="moodNoteDraft" maxlength="120"
              placeholder="пара слов о том, как проходит день…" value="${esc(state.moodNoteDraft)}">
            ${state.moodReply ? `<div class="mood-reply">${esc(state.moodReply)}</div>` : ''}
          </div>

          <div class="quick-row">
            <button type="button" class="quick-tile" data-hub="quick-hug">
              <span class="qt-ico">❤️</span>
              <span class="qt-txt"><b>Послать тепло</b><small>объятий: ${state.hugs}</small></span>
            </button>
            <button type="button" class="quick-tile" data-hub="goto-plan" data-sub="wishes">
              <span class="qt-ico">🌠</span>
              <span class="qt-txt"><b>Мои желания</b><small>сохранено: ${state.wishes.length}</small></span>
            </button>
          </div>

          <div class="glass-card recap-hero">
            <div class="recap-hero-glow" aria-hidden="true"></div>
            <div class="recap-hero-body">
              <div class="gc-eyebrow gold">🎄 ИТОГИ 2026 ГОДА</div>
              <h2 class="recap-hero-title">Новогодняя сказка и открытки</h2>
              <p class="recap-hero-sub">Ёлка из слов, золотая спираль и все 9 памятных карточек 2026 года</p>
              <button type="button" class="btn-primary" data-hub="open-recap">▶ Открыть «Итоги 2026»</button>
            </div>
          </div>
        </section>
      `;
    }

    function renderPlansTab() {
      const sub = state.planSub;
      let inner = '';

      if (sub === 'wishes') {
        inner = `
          <div class="glass-card wish-panel">
            <div class="wish-orb${state.wishSent ? ' sent' : ''}" aria-hidden="true"><div class="wish-flame"></div></div>
            <h2 class="panel-title">Загадай желание</h2>
            <p class="panel-sub">Напиши, чего хочется — пусть звёзды сохранят ✨</p>
            ${state.wishSent ? `
              <div class="wish-done">
                <div class="wish-done-title">Желание улетело к звёздам ✨</div>
                <p class="wish-done-text">Пусть оно обязательно сбудется.</p>
                <button type="button" class="wish-again" data-hub="reset-wish">загадать ещё одно</button>
              </div>
            ` : `
              <div class="wish-form">
                <input type="text" class="wish-input" data-bind="wishDraft" maxlength="200"
                  placeholder="чего хочется прямо сейчас…" value="${esc(state.wishDraft)}">
                <button type="button" class="btn-primary" data-hub="send-wish">✨ Отправить к звёздам</button>
              </div>
            `}
          </div>

          <div class="list-block">
            <div class="list-head">Мои желания (${state.wishes.length})</div>
            ${state.wishes.length ? state.wishes.map((w) => `
              <div class="wish-item${w.status === 'done' ? ' done' : ''}">
                <div class="wish-item-row"><span>${w.status === 'done' ? '✅' : '✨'} ${esc(w.text)}</span></div>
                ${w.admin_reply ? `<div class="wish-reply">💌 ${esc(w.admin_reply)}</div>` : ''}
              </div>
            `).join('') : '<div class="empty-hint">Здесь хранятся все твои желания ✨</div>'}
          </div>
        `;
      } else if (sub === 'coupons') {
        inner = `
          <div class="glass-card">
            <div class="gc-eyebrow gold">🎟️ КУПОНЫ ДЛЯ ЛИЗЫ</div>
            <p class="gc-sub">Выбирай любой, когда захочется</p>
            <div class="coupon-list">
              ${state.coupons.map((c) => {
                const st = c.status || 'available';
                const cls = st === 'done' ? ' done' : (st === 'active' ? ' used' : '');
                const lbl = st === 'done' ? '★ исполнено' : (st === 'active' ? '✓ ждёт тебя' : 'взять');
                return `
                  <button type="button" class="coupon${cls}" data-hub="toggle-coupon" data-id="${esc(c.id)}">
                    <span class="coupon-ico">${esc(c.icon || '🎟️')}</span>
                    <span class="coupon-info">
                      <span class="coupon-name">${esc(c.title)}</span>
                      <span class="coupon-desc">${esc(c.desc || '')}</span>
                    </span>
                    <span class="coupon-stamp">${lbl}</span>
                  </button>
                `;
              }).join('')}
            </div>
          </div>
        `;
      } else {
        inner = `
          <div class="glass-card">
            <div class="row-between">
              <div>
                <div class="gc-eyebrow mint">🗺️ КОПИЛКА СВИДАНИЙ</div>
                <p class="gc-sub">Отмечай, что хочется в ближайшее время, или добавляй свои идеи</p>
              </div>
              <button type="button" class="mini-add" data-hub="toggle-date-form">${state.dateFormOpen ? '✕' : '+ идея'}</button>
            </div>
            ${state.dateFormOpen ? `
              <div class="inline-form">
                <input type="text" class="hub-input" data-bind="dateDraftTitle" maxlength="90" placeholder="Куда сходим или чем займёмся…" value="${esc(state.dateDraftTitle)}">
                <input type="text" class="hub-input" data-bind="dateDraftDesc" maxlength="140" placeholder="Детали (необязательно)…" value="${esc(state.dateDraftDesc)}">
                <button type="button" class="btn-primary" data-hub="save-date">💞 Добавить в список</button>
              </div>
            ` : ''}
            <div class="date-list">
              ${state.dates.map((d) => {
                const st = d.status || 'idea';
                const cls = st === 'done' ? ' done' : (st === 'want' ? ' want' : '');
                const lbl = st === 'done' ? '✅ сбылось' : (st === 'want' ? '🔥 хочу скоро' : 'выбрать');
                return `
                  <button type="button" class="date-item${cls}" data-hub="toggle-date" data-id="${esc(d.id)}">
                    <span class="date-ico">${esc(d.icon || '✨')}</span>
                    <span class="date-info">
                      <span class="date-name">${esc(d.title)}</span>
                      ${d.desc ? `<span class="date-desc">${esc(d.desc)}</span>` : ''}
                    </span>
                    <span class="date-badge">${lbl}</span>
                  </button>
                `;
              }).join('')}
            </div>
          </div>
        `;
      }

      return `
        <section class="hub-section fade-in">
          <div class="seg-bar">
            <button type="button" class="seg-btn${sub === 'wishes' ? ' active' : ''}" data-hub="set-sub" data-sub="wishes">🌠 Желания</button>
            <button type="button" class="seg-btn${sub === 'coupons' ? ' active' : ''}" data-hub="set-sub" data-sub="coupons">🎟️ Купоны</button>
            <button type="button" class="seg-btn${sub === 'dates' ? ' active' : ''}" data-hub="set-sub" data-sub="dates">🗺️ Свидания</button>
          </div>
          ${inner}
        </section>
      `;
    }

    function renderMomentsTab() {
      return `
        <section class="hub-section fade-in">
          <div class="glass-card">
            <div class="row-between">
              <div>
                <div class="gc-eyebrow rose">📖 ДНЕВНИК НАШИХ МОМЕНТОВ</div>
                <p class="gc-sub">Сохраняй маленькие и большие события, чтобы перечитывать их позже</p>
              </div>
              <button type="button" class="mini-add" data-hub="toggle-mem-form">${state.memFormOpen ? '✕' : '+ момент'}</button>
            </div>
            ${state.memFormOpen ? `
              <div class="inline-form">
                <input type="text" class="hub-input" data-bind="memDraftDate" maxlength="20" placeholder="Когда (например Январь 2027)…" value="${esc(state.memDraftDate)}">
                <input type="text" class="hub-input" data-bind="memDraftTitle" maxlength="90" placeholder="Что случилось…" value="${esc(state.memDraftTitle)}">
                <input type="text" class="hub-input" data-bind="memDraftText" maxlength="240" placeholder="Пара тёплых слов об этом дне…" value="${esc(state.memDraftText)}">
                <button type="button" class="btn-primary" data-hub="save-mem">✨ Сохранить момент</button>
              </div>
            ` : ''}
            <div class="timeline">
              ${state.memories.map((m) => `
                <div class="tl-item">
                  <div class="tl-dot">${esc(m.icon || '✨')}</div>
                  <div class="tl-body">
                    <span class="tl-date">${esc(m.date_label || '2026')}</span>
                    <div class="tl-title">${esc(m.title)}</div>
                    ${m.text ? `<p class="tl-text">${esc(m.text)}</p>` : ''}
                  </div>
                </div>
              `).join('')}
            </div>
          </div>
        </section>
      `;
    }

    function renderCozyTab() {
      const comfortText = (comfortCard.items || [])[state.comfortIdx] || '';
      const frItem = (frCard.items || [])[state.frenchIdx] || null;
      const isFrFav = state.frenchFavs.includes(state.frenchIdx);
      const gItems = gCard.items || [];
      const gLast = state.genshinLast;

      return `
        <section class="hub-section fade-in">
          <div class="glass-card">
            <div class="gc-eyebrow rose">🌙 КОГДА НУЖНА ПОДДЕРЖКА</div>
            <div class="cozy-quote">${esc(comfortText)}</div>
            <button type="button" class="btn-primary" data-hub="next-comfort">🤍 Обнять словами</button>
          </div>

          ${frItem ? `
            <div class="glass-card daily-fr">
              <div class="gc-eyebrow gold">🥐 ФРАНЦУЗСКИЙ НА СЕГОДНЯ</div>
              <div class="daily-fr-main">«${esc(frItem.fr)}»</div>
              <div class="daily-fr-pron">[ ${esc(frItem.pron)} ]</div>
              <div class="daily-fr-ru">${esc(frItem.ru)}</div>
              <div class="french-actions cozy-fr-act">
                <button type="button" class="card-cta french-fav${isFrFav ? ' on' : ''}" data-hub="fav-french">${isFrFav ? '♥ в любимых' : '♡ нравится'}</button>
                <button type="button" class="card-ghost" data-hub="next-french">другая →</button>
              </div>
            </div>
          ` : ''}

          <div class="glass-card cozy-genshin">
            <div class="row-between">
              <div class="gc-eyebrow gold">✦ МОЛИТВА ДНЯ · 5★</div>
              <span class="g-primo">✦ ∞</span>
            </div>
            ${gLast ? `
              <div class="cozy-g-drop${state.genshinFlash ? ' flash' : ''}">
                <div class="g-stars">★ ★ ★ ★ ★</div>
                <div class="cozy-g-name">${esc(gLast.icon || '✦')} ${esc(gLast.name)}</div>
                <div class="cozy-g-lore">${esc(gLast.lore)}</div>
              </div>
            ` : `<p class="gc-sub">100% гарант на тёплую 5★ легендарку — коллекция ${state.genshinPulled.length} из ${gItems.length}</p>`}
            <button type="button" class="card-cta g-pull-btn" data-hub="genshin-pull">✦ Помолиться · 160 ✦</button>
          </div>

          <div class="glass-card love-pulse-card">
            <div class="gc-eyebrow rose">❤️ ПОСЛАТЬ ТЕПЛО</div>
            <div class="pulse-stage compact">
              <button type="button" class="pulse-btn" data-hub="big-hug" aria-label="Послать тепло">
                <span class="pulse-ring r1"></span>
                <span class="pulse-ring r2"></span>
                <span class="pulse-heart">♥</span>
              </button>
            </div>
            <div class="pulse-count">${state.hugs ? `послано тепла: <b>${state.hugs}</b> 🤍` : 'коснись сердца, когда хочется почувствовать тепло'}</div>
          </div>
        </section>
      `;
    }

    function render() {
      Array.from(navEl.querySelectorAll('[data-tab]')).forEach((b) => {
        b.classList.toggle('active', b.dataset.tab === state.tab);
      });
      if (state.tab === 'home') contentEl.innerHTML = renderHome();
      else if (state.tab === 'plans') contentEl.innerHTML = renderPlansTab();
      else if (state.tab === 'moments') contentEl.innerHTML = renderMomentsTab();
      else contentEl.innerHTML = renderCozyTab();
      state.genshinFlash = false;
    }

    /* ---------------- Обработчики ---------------- */
    navEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-tab]');
      if (!btn || btn.dataset.tab === state.tab) return;
      state.tab = btn.dataset.tab;
      contentEl.scrollTop = 0;
      haptic('light');
      render();
    });

    if (recapPill) {
      recapPill.addEventListener('click', () => {
        if (Scene && Scene.openRecap) Scene.openRecap(0);
      });
    }

    contentEl.addEventListener('input', (e) => {
      const key = e.target.dataset && e.target.dataset.bind;
      if (key && key in state) state[key] = e.target.value;
    });

    contentEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.dataset && e.target.dataset.bind === 'wishDraft') {
        const b = contentEl.querySelector('[data-hub="send-wish"]');
        if (b) b.click();
      }
    });

    contentEl.addEventListener('click', (e) => {
      const hubBtn = e.target.closest('[data-hub]');
      if (!hubBtn) return;
      const act = hubBtn.dataset.hub;

      if (act === 'open-recap') {
        if (Scene && Scene.openRecap) Scene.openRecap(0);
      } else if (act === 'pick-mood') {
        const mid = hubBtn.dataset.id;
        const m = (CFG.moods || []).find((x) => x.id === mid);
        if (!m) return;
        const note = (state.moodNoteDraft || '').trim();
        state.lastMood = { mood_id: m.id, mood_label: `${m.icon} ${m.label}`, note };
        state.moodReply = m.reply;
        state.moodNoteDraft = '';
        spark(e, 'rose', 1.15);
        haptic('success');
        render();
        sendEvent('mood', { id: m.id, label: `${m.icon} ${m.label}`, note }, { queueIfOffline: true });
      } else if (act === 'quick-hug' || act === 'big-hug') {
        state.hugs += 1;
        writeStore(ST_HUGS, state.hugs);
        spark(e, 'rose', act === 'big-hug' ? 1.45 : 1.0);
        haptic('medium');
        render();
        if (act === 'big-hug') {
          const b = contentEl.querySelector('.pulse-btn');
          if (b) { b.classList.add('beating'); setTimeout(() => b.classList.remove('beating'), 500); }
        }
        sendEvent('pulse', { total: state.hugs });
      } else if (act === 'goto-plan') {
        state.tab = 'plans';
        state.planSub = hubBtn.dataset.sub || 'wishes';
        contentEl.scrollTop = 0;
        haptic('light');
        render();
      } else if (act === 'set-sub') {
        state.planSub = hubBtn.dataset.sub;
        haptic('light');
        render();
      } else if (act === 'send-wish') {
        const text = (state.wishDraft || '').trim();
        if (!text) {
          const inp = contentEl.querySelector('.wish-input');
          if (inp) { inp.focus(); inp.classList.add('shake'); setTimeout(() => inp.classList.remove('shake'), 380); }
          return;
        }
        state.wishSent = true;
        state.wishDraft = '';
        state.wishes = [{ text, status: 'new', admin_reply: '' }].concat(state.wishes).slice(0, 20);
        writeStore(ST_WISHES, state.wishes);
        spark(e, 'gold', 1.6);
        haptic('success');
        render();
        sendEvent('wish', { text }, { queueIfOffline: true });
      } else if (act === 'reset-wish') {
        state.wishSent = false;
        haptic('light');
        render();
      } else if (act === 'toggle-coupon') {
        const id = hubBtn.dataset.id;
        const c = state.coupons.find((x) => String(x.id) === String(id));
        if (!c || c.status === 'done') return;
        c.status = c.status === 'active' ? 'available' : 'active';
        writeStore(ST_COUPONS, state.coupons);
        if (c.status === 'active') { spark(e, 'gold', 1.25); haptic('success'); }
        else haptic('light');
        render();
        sendEvent('coupon', { id }, { queueIfOffline: true });
      } else if (act === 'toggle-date-form') {
        state.dateFormOpen = !state.dateFormOpen;
        haptic('light');
        render();
      } else if (act === 'save-date') {
        const title = (state.dateDraftTitle || '').trim();
        if (!title) return;
        const desc = (state.dateDraftDesc || '').trim();
        state.dates = [{ id: Date.now(), icon: '💞', title, desc, status: 'want' }].concat(state.dates);
        writeStore(ST_DATES, state.dates);
        state.dateDraftTitle = '';
        state.dateDraftDesc = '';
        state.dateFormOpen = false;
        spark(e, 'rose', 1.3);
        haptic('success');
        render();
        sendEvent('date_add', { title, desc }, { queueIfOffline: true });
      } else if (act === 'toggle-date') {
        const id = Number(hubBtn.dataset.id);
        const d = state.dates.find((x) => Number(x.id) === id);
        if (!d || d.status === 'done') return;
        d.status = d.status === 'want' ? 'idea' : 'want';
        writeStore(ST_DATES, state.dates);
        if (d.status === 'want') { spark(e, 'mint', 1.15); haptic('success'); }
        else haptic('light');
        render();
        sendEvent('date_toggle', { id }, { queueIfOffline: true });
      } else if (act === 'toggle-mem-form') {
        state.memFormOpen = !state.memFormOpen;
        haptic('light');
        render();
      } else if (act === 'save-mem') {
        const title = (state.memDraftTitle || '').trim();
        if (!title) return;
        const text = (state.memDraftText || '').trim();
        const dateLabel = (state.memDraftDate || '2027').trim();
        state.memories = [{ id: Date.now(), date_label: dateLabel, icon: '✨', title, text }].concat(state.memories);
        writeStore(ST_MEMORIES, state.memories);
        state.memDraftTitle = '';
        state.memDraftText = '';
        state.memFormOpen = false;
        spark(e, 'gold', 1.3);
        haptic('success');
        render();
        sendEvent('memory_add', { title, text, date_label: dateLabel }, { queueIfOffline: true });
      } else if (act === 'next-comfort') {
        const n = (comfortCard.items || []).length;
        state.comfortIdx = Cards ? Cards.nextNonRepeating(state.comfortIdx, n) : ((state.comfortIdx + 1) % Math.max(1, n));
        spark(e, 'rose', 1.0);
        haptic('soft');
        render();
      } else if (act === 'next-french') {
        const n = (frCard.items || []).length;
        state.frenchIdx = n ? (state.frenchIdx + 1) % n : 0;
        spark(e, 'gold', 0.8);
        haptic('light');
        render();
      } else if (act === 'fav-french') {
        const fi = state.frenchIdx;
        const item = (frCard.items || [])[fi];
        if (!item) return;
        const has = state.frenchFavs.includes(fi);
        state.frenchFavs = has ? state.frenchFavs.filter((x) => x !== fi) : state.frenchFavs.concat(fi);
        writeStore(ST_FRENCH, state.frenchFavs);
        spark(e, 'rose', has ? 0.6 : 1.25);
        haptic(has ? 'light' : 'success');
        render();
        sendEvent('french_fav', { idx: fi, fr: item.fr, ru: item.ru });
      } else if (act === 'genshin-pull') {
        const items = gCard.items || [];
        if (!items.length) return;
        const unpulled = items.filter((it) => !state.genshinPulled.includes(it.id));
        const pool = unpulled.length ? unpulled : items;
        const pick = pool[Math.floor(Math.random() * pool.length)];
        state.genshinLast = pick;
        state.genshinFlash = true;
        if (!state.genshinPulled.includes(pick.id)) {
          state.genshinPulled = state.genshinPulled.concat(pick.id);
          writeStore(ST_GENSHIN, state.genshinPulled);
        }
        spark(e, 'gold', 1.75);
        haptic('success');
        render();
        sendEvent('genshin_pull', { id: pick.id, name: pick.name });
      }
    });

    setInterval(() => {
      if (state.tab === 'home' && state.startDate) {
        const el = document.getElementById('together-counter');
        const t = formatTogether(state.startDate);
        if (el && t) el.innerHTML = `❤️ мы вместе: <b>${esc(t.label)}</b>`;
      }
    }, 30000);

    render();

    if (Api && params.get('pause') !== '1') {
      Api.fetchState().then((st) => { if (st) applyServerState(st); });
      const tg = window.Telegram && window.Telegram.WebApp;
      Api.sendEvent('visit', { source: tg && tg.initData ? 'telegram' : 'web' });
    }
  }

  function applyState(st) {
    if (activeApplier) activeApplier(st);
  }

  return { init, applyState, getGreeting, formatTogether, getDailyFrench, plural };
});
