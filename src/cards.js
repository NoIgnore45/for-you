/**
 * Интерактивная колода из 9 стеклянных карточек для Лизы:
 * письмо (+ живая записка от Кирилла), французский, баннер Геншин 5★,
 * причины, купоны (с синхронизацией с БД), поддержка, обещания, желания (летят в ЛС + БД + ответы!), тепло.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LoveCards = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const STORAGE_COUPONS = 'liza_coupons_v1';
  const STORAGE_HUGS = 'liza_hugs_v1';
  const STORAGE_WISHES = 'liza_wishes_v1';
  const STORAGE_FRENCH = 'liza_french_v1';
  const STORAGE_GENSHIN = 'liza_genshin_v1';

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function nextNonRepeating(current, length, randFn) {
    if (length <= 1) return 0;
    const r = typeof randFn === 'function' ? randFn() : Math.random();
    return (current + 1 + Math.floor(r * (length - 1))) % length;
  }

  function readStore(key, fallback) {
    try {
      const raw = window.localStorage && window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function writeStore(key, value) {
    try {
      if (window.localStorage) window.localStorage.setItem(key, JSON.stringify(value));
    } catch (e) { /* noop */ }
  }

  /** Рендер HTML-содержимого для всех 9 типов карточек */
  function renderCardInner(card, state) {
    const tag = `<div class="card-tag">${esc(card.tag || '')}</div>`;
    const title = `<h2 class="card-title">${esc(card.title || '')}</h2>`;
    const sub = card.subtitle ? `<p class="card-sub">${esc(card.subtitle)}</p>` : '';

    switch (card.type) {
      case 'letter': {
        const body = (card.paragraphs || []).map((p) => `<p class="letter-p">${esc(p)}</p>`).join('');
        const liveNote = state.adminNote
          ? `<div class="admin-banner"><span class="ab-label">💌 записка для тебя прямо сейчас</span><span class="ab-text">${esc(state.adminNote)}</span></div>`
          : '';
        return (
          `${tag}` +
          `<div class="letter-seal" aria-hidden="true"><span>♥</span></div>` +
          `${title}${liveNote}` +
          `<div class="letter-body">${body}</div>` +
          (card.signature ? `<div class="letter-sign">${esc(card.signature)}</div>` : '')
        );
      }

      case 'french': {
        const items = card.items || [];
        const idx = state.frenchIdx || 0;
        const item = items[idx] || { fr: '', pron: '', ru: '' };
        const favs = state.frenchFavs || [];
        const isFav = favs.includes(idx);
        return (
          `${tag}` +
          `<div class="paris-emblem" aria-hidden="true">🥐</div>` +
          `${title}${sub}` +
          `<div class="french-box">` +
            `<div class="french-num">${idx + 1} / ${items.length}</div>` +
            `<div class="french-phrase">«${esc(item.fr)}»</div>` +
            (item.pron ? `<div class="french-pron">[ ${esc(item.pron)} ]</div>` : '') +
            `<div class="french-ru">${esc(item.ru)}</div>` +
          `</div>` +
          `<div class="french-actions">` +
            `<button type="button" class="card-cta french-fav${isFav ? ' on' : ''}" data-action="fav-french">${isFav ? '♥ в любимых' : '♡ нравится'}</button>` +
            `<button type="button" class="card-ghost french-next" data-action="next-french">дальше →</button>` +
          `</div>`
        );
      }

      case 'genshin': {
        const items = card.items || [];
        const pulled = state.genshinPulled || [];
        const last = state.genshinLast || null;
        const wb = typeof window !== 'undefined' && window.LoveWishBanner;
        const dropHtml = last
          ? `<div class="g-drop${state.genshinFlash ? ' flash' : ''}">` +
              `<div class="g-stars" aria-label="5 звёзд">★ ★ ★ ★ ★</div>` +
              (wb ? `<div class="g-art-mini">${wb.getItemArt(last.id)}</div>` : `<div class="g-ico">${esc(last.icon || '✦')}</div>`) +
              `<div class="g-elem">${esc(last.element || '5★')}</div>` +
              `<div class="g-name">${esc(last.name)}</div>` +
              `<p class="g-lore">${esc(last.lore)}</p>` +
            `</div>`
          : `<div class="g-banner">` +
              (wb ? `<div class="g-hero-art">${wb.getBannerHeroArt()}</div>` : `<div class="g-meteor" aria-hidden="true">✦</div>`) +
              `<div class="g-banner-stars">★ ★ ★ ★ ★</div>` +
              `<div class="g-banner-txt">Золотой метеор уже готов упасть.<br>Нажми «Помолиться» — 5★ гарантирована!</div>` +
            `</div>`;
        return (
          `<div class="g-head">${tag}<span class="g-primo">✦ ∞</span></div>` +
          `${title}${sub}` +
          `${dropHtml}` +
          `<button type="button" class="card-cta g-pull-btn" data-action="genshin-pull">${esc(card.button || '✦ Помолиться · 160 ✦')}</button>` +
          `<div class="g-foot">коллекция 5★: <b>${pulled.length}</b> из ${items.length}</div>`
        );
      }

      case 'reasons': {
        const items = card.items || [];
        const idx = state.reasonIdx || 0;
        const text = items[idx] || '';
        const hearts = items.map((_, i) => `<span class="r-dot${i <= idx ? ' on' : ''}">♥</span>`).join('');
        return (
          `${tag}${title}${sub}` +
          `<button type="button" class="reason-box" data-action="next-reason">` +
            `<span class="reason-num">${idx + 1} / ${items.length}</span>` +
            `<span class="reason-text">${esc(text)}</span>` +
            `<span class="reason-hint">нажми, чтобы открыть следующую →</span>` +
          `</button>` +
          `<div class="reason-dots">${hearts}</div>`
        );
      }

      case 'coupons': {
        // Если сервер прислал список купонов из БД (включая кастомные от Кирилла!) — используем его
        const items = (state.serverCoupons && state.serverCoupons.length)
          ? state.serverCoupons
          : (card.items || []).map((c) => ({ ...c, status: (state.coupons && state.coupons[c.id]) ? 'active' : 'available' }));
        const list = items.map((c) => {
          const st = c.status || 'available';
          const cls = st === 'done' ? ' done' : (st === 'active' ? ' used' : '');
          const label = st === 'done' ? '★ исполнено' : (st === 'active' ? '✓ ждёт тебя' : 'взять');
          return (
            `<button type="button" class="coupon${cls}" data-action="toggle-coupon" data-id="${esc(c.id)}">` +
              `<span class="coupon-ico">${esc(c.icon || '🎟️')}</span>` +
              `<span class="coupon-info">` +
                `<span class="coupon-name">${esc(c.title)}</span>` +
                `<span class="coupon-desc">${esc(c.desc || '')}</span>` +
              `</span>` +
              `<span class="coupon-stamp">${label}</span>` +
            `</button>`
          );
        }).join('');
        return `${tag}${title}${sub}<div class="coupon-list">${list}</div>`;
      }

      case 'comfort': {
        const items = card.items || [];
        const idx = state.comfortIdx || 0;
        return (
          `${tag}${title}${sub}` +
          `<div class="comfort-quote"><span class="comfort-text">${esc(items[idx] || '')}</span></div>` +
          `<button type="button" class="card-cta" data-action="next-comfort">${esc(card.button || '🤍 ещё тёплых слов')}</button>`
        );
      }

      case 'promises': {
        const lit = state.promises || {};
        const items = card.items || [];
        const count = items.filter((_, i) => lit[i] || lit[String(i)]).length;
        const rows = items.map((text, i) => {
          const isLit = !!(lit[i] || lit[String(i)]);
          return (
            `<button type="button" class="promise${isLit ? ' lit' : ''}" data-action="toggle-promise" data-idx="${i}">` +
              `<span class="promise-star" aria-hidden="true">${isLit ? '✦' : '✧'}</span>` +
              `<span class="promise-text">${esc(text)}</span>` +
            `</button>`
          );
        }).join('');
        return (
          `${tag}${title}${sub}` +
          `<div class="promise-list">${rows}</div>` +
          `<div class="promise-foot">зажжено звёзд: <b>${count}</b> из ${items.length}</div>`
        );
      }

      case 'wish': {
        const sent = !!state.wishSent;
        const wishes = (state.wishes || []).slice(0, 3);
        const hist = wishes.length
          ? `<div class="wish-hist">` +
              wishes.map((w) => (
                `<div class="wish-item${w.status === 'done' ? ' done' : ''}">` +
                  `<div class="wish-item-row"><span>${w.status === 'done' ? '✅' : '✨'} ${esc(w.text)}</span></div>` +
                  (w.admin_reply ? `<div class="wish-reply">💌 ${esc(w.admin_reply)}</div>` : '') +
                `</div>`
              )).join('') +
            `</div>`
          : '';
        return (
          `${tag}${title}${sub}` +
          `<div class="wish-orb${sent ? ' sent' : ''}" aria-hidden="true"><div class="wish-flame"></div></div>` +
          (sent
            ? `<div class="wish-done">` +
                `<div class="wish-done-title">${esc(card.sentTitle || 'Желание отправлено ✨')}</div>` +
                `<p class="wish-done-text">${esc(state.wishStatusNote || card.sentText || '')}</p>` +
                `<button type="button" class="wish-again" data-action="reset-wish">загадать ещё одно</button>` +
              `</div>`
            : `<div class="wish-form">` +
                `<input type="text" class="wish-input" maxlength="200" placeholder="${esc(card.placeholder || 'твоё желание…')}" value="${esc(state.wishDraft || '')}">` +
                `<button type="button" class="card-cta" data-action="send-wish">${esc(card.button || '✨ отправить к звёздам')}</button>` +
              `</div>`) +
          hist
        );
      }

      case 'pulse': {
        const hugs = state.hugs || 0;
        return (
          `${tag}${title}${sub}` +
          `<div class="pulse-stage">` +
            `<button type="button" class="pulse-btn" data-action="send-pulse" aria-label="Отправить тепло">` +
              `<span class="pulse-ring r1"></span>` +
              `<span class="pulse-ring r2"></span>` +
              `<span class="pulse-heart">♥</span>` +
            `</button>` +
          `</div>` +
          `<div class="pulse-count">${hugs ? `послано тепла: <b>${hugs}</b> 🤍` : 'коснись сердца, чтобы почувствовать тепло'}</div>` +
          `<button type="button" class="card-ghost" data-action="close-deck">${esc(card.backButton || '← вернуться к ёлке')}</button>`
        );
      }

      default:
        return `${tag}${title}${sub}`;
    }
  }

  /** Контроллер колоды карточек */
  class Deck {
    constructor(overlayEl, cards, hooks) {
      this.el = overlayEl;
      this.cards = Array.isArray(cards) ? cards : [];
      this.hooks = hooks || {};
      this.index = 0;
      this.isOpen = false;
      this.state = {
        adminNote: '',
        frenchIdx: 0,
        frenchFavs: readStore(STORAGE_FRENCH, []),
        genshinPulled: readStore(STORAGE_GENSHIN, []),
        genshinLast: null,
        genshinFlash: false,
        reasonIdx: 0,
        comfortIdx: 0,
        coupons: readStore(STORAGE_COUPONS, {}),
        serverCoupons: null,
        promises: {},
        wishes: readStore(STORAGE_WISHES, []),
        wishSent: false,
        wishDraft: '',
        wishStatusNote: '',
        hugs: Number(readStore(STORAGE_HUGS, 0)) || 0,
      };

      this.viewport = overlayEl.querySelector('.deck-viewport');
      this.track = overlayEl.querySelector('.deck-track');
      this.dotsEl = overlayEl.querySelector('.deck-dots');
      this.counterEl = overlayEl.querySelector('.deck-counter');
      this.prevBtn = overlayEl.querySelector('.deck-prev');
      this.nextBtn = overlayEl.querySelector('.deck-next');
      this.closeBtn = overlayEl.querySelector('.deck-close');

      this._build();
      this._bindEvents();
    }

    /** Применяет живое состояние из БД (записка Кирилла, ответы на желания, кастомные купоны) */
    applyServerState(st) {
      if (!st) return;
      if (typeof st.admin_note === 'string') this.state.adminNote = st.admin_note;
      if (Array.isArray(st.coupons) && st.coupons.length) this.state.serverCoupons = st.coupons;
      if (Array.isArray(st.wishes)) {
        this.state.wishes = st.wishes;
        writeStore(STORAGE_WISHES, st.wishes);
      }
      if (typeof st.hugs === 'number' && st.hugs > this.state.hugs) {
        this.state.hugs = st.hugs;
        writeStore(STORAGE_HUGS, st.hugs);
      }
      if (st.promises && typeof st.promises === 'object') this.state.promises = st.promises;
      if (Array.isArray(st.french_favs)) {
        this.state.frenchFavs = st.french_favs;
        writeStore(STORAGE_FRENCH, st.french_favs);
      }
      if (Array.isArray(st.genshin_pulled)) {
        this.state.genshinPulled = st.genshin_pulled;
        writeStore(STORAGE_GENSHIN, st.genshin_pulled);
      }
      this.cards.forEach((_, i) => this._rerenderCard(i));
    }

    _send(type, payload, opts) {
      if (!this.hooks.onEvent) return Promise.resolve(null);
      return this.hooks.onEvent(type, payload, opts).then((res) => {
        if (res && res.state) this.applyServerState(res.state);
        return res;
      });
    }

    _build() {
      this.track.innerHTML = this.cards.map((card, i) => (
        `<div class="deck-slide" data-slide="${i}">` +
          `<article class="love-card theme-${esc(card.theme || 'rose')}" data-type="${esc(card.type)}">` +
            `<div class="card-glow" aria-hidden="true"></div>` +
            `<div class="card-inner">${renderCardInner(card, this.state)}</div>` +
          `</article>` +
        `</div>`
      )).join('');

      this.dotsEl.innerHTML = this.cards.map((_, i) => (
        `<button type="button" class="deck-dot${i === 0 ? ' active' : ''}" data-go="${i}" aria-label="Карточка ${i + 1}"></button>`
      )).join('');

      this._syncUI(false);
    }

    _rerenderCard(idx) {
      const slide = this.track.children[idx];
      if (!slide) return;
      const inner = slide.querySelector('.card-inner');
      if (inner) inner.innerHTML = renderCardInner(this.cards[idx], this.state);
    }

    _spark(ev, kind, power) {
      if (!this.hooks.onSpark) return;
      let x = window.innerWidth / 2;
      let y = window.innerHeight / 2;
      if (ev && typeof ev.clientX === 'number' && ev.clientX > 0) {
        x = ev.clientX;
        y = ev.clientY;
      } else if (ev && ev.currentTarget && ev.currentTarget.getBoundingClientRect) {
        const r = ev.currentTarget.getBoundingClientRect();
        x = r.left + r.width / 2;
        y = r.top + r.height / 2;
      }
      this.hooks.onSpark(x, y, kind || 'gold', power || 1);
    }

    _haptic(kind) {
      if (this.hooks.onHaptic) this.hooks.onHaptic(kind || 'light');
    }

    open(startIndex) {
      if (!this.cards.length) return;
      if (typeof startIndex === 'number' && startIndex >= 0 && startIndex < this.cards.length) {
        this.index = startIndex;
      }
      this.isOpen = true;
      document.body.classList.add('cards-open');
      this.el.classList.add('open');
      this.el.setAttribute('aria-hidden', 'false');
      this._syncUI(false);
      this._haptic('soft');
    }

    close() {
      this.isOpen = false;
      document.body.classList.remove('cards-open');
      this.el.classList.remove('open');
      this.el.setAttribute('aria-hidden', 'true');
      this._haptic('light');
    }

    goTo(idx) {
      if (!this.cards.length) return;
      const next = Math.max(0, Math.min(this.cards.length - 1, idx));
      if (next !== this.index) this._haptic('light');
      this.index = next;
      this._syncUI(true);
    }

    _syncUI(animate) {
      this.track.style.transition = animate ? '' : 'none';
      this.track.style.transform = `translate3d(${-this.index * 100}%, 0, 0)`;
      if (!animate) {
        void this.track.offsetWidth;
        this.track.style.transition = '';
      }
      Array.from(this.dotsEl.children).forEach((d, i) => d.classList.toggle('active', i === this.index));
      Array.from(this.track.children).forEach((s, i) => s.classList.toggle('active', i === this.index));
      if (this.counterEl) this.counterEl.textContent = `${this.index + 1} / ${this.cards.length}`;
      if (this.prevBtn) this.prevBtn.disabled = this.index === 0;
      if (this.nextBtn) this.nextBtn.disabled = this.index >= this.cards.length - 1;
    }

    _bindEvents() {
      if (this.closeBtn) this.closeBtn.addEventListener('click', () => this.close());
      if (this.prevBtn) this.prevBtn.addEventListener('click', () => this.goTo(this.index - 1));
      if (this.nextBtn) this.nextBtn.addEventListener('click', () => this.goTo(this.index + 1));

      this.dotsEl.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-go]');
        if (btn) this.goTo(Number(btn.dataset.go));
      });

      this.el.addEventListener('click', (e) => {
        if (e.target === this.el) this.close();
      });

      this.track.addEventListener('input', (e) => {
        if (e.target.classList.contains('wish-input')) {
          this.state.wishDraft = e.target.value;
        }
      });

      let suppressClick = false;
      this.track.addEventListener('click', (e) => {
        if (suppressClick) { suppressClick = false; return; }
        const btn = e.target.closest('[data-action]');
        if (!btn) return;
        const slide = btn.closest('.deck-slide');
        const idx = slide ? Number(slide.dataset.slide) : this.index;
        const card = this.cards[idx];
        const act = btn.dataset.action;

        if (act === 'next-french' && card) {
          const n = (card.items || []).length;
          this.state.frenchIdx = n ? (this.state.frenchIdx + 1) % n : 0;
          this._rerenderCard(idx);
          this._spark(e, 'gold', 0.8);
          this._haptic('light');
        } else if (act === 'fav-french' && card) {
          const fi = this.state.frenchIdx || 0;
          const item = (card.items || [])[fi];
          if (!item) return;
          const has = this.state.frenchFavs.includes(fi);
          this.state.frenchFavs = has
            ? this.state.frenchFavs.filter((x) => x !== fi)
            : this.state.frenchFavs.concat(fi);
          writeStore(STORAGE_FRENCH, this.state.frenchFavs);
          this._rerenderCard(idx);
          this._spark(e, 'rose', has ? 0.6 : 1.25);
          this._haptic(has ? 'light' : 'success');
          this._send('french_fav', { idx: fi, fr: item.fr, ru: item.ru });
        } else if (act === 'genshin-pull' && card) {
          const items = card.items || [];
          if (!items.length) return;
          // Приоритет новым (невыбитым) 5★, чтобы коллекция собиралась приятно
          const unpulled = items.filter((it) => !this.state.genshinPulled.includes(it.id));
          const pool = unpulled.length ? unpulled : items;
          const pick = pool[Math.floor(Math.random() * pool.length)];
          this.state.genshinLast = pick;
          this.state.genshinFlash = true;
          if (!this.state.genshinPulled.includes(pick.id)) {
            this.state.genshinPulled = this.state.genshinPulled.concat(pick.id);
            writeStore(STORAGE_GENSHIN, this.state.genshinPulled);
          }
          this._rerenderCard(idx);
          this._spark(e, 'gold', 1.7);
          this._haptic('success');
          this._send('genshin_pull', { id: pick.id, name: pick.name });
          if (typeof window !== 'undefined' && window.LoveWishBanner && window.LoveWishBanner.playWishOverlay) {
            window.LoveWishBanner.playWishOverlay(pick, {
              onHaptic: (k) => this._haptic(k),
              onBurst: () => this._spark(null, 'gold', 1.8),
              onAgain: () => { const b = this.track.querySelector('[data-action="genshin-pull"]'); if (b) b.click(); },
            });
          }
        } else if (act === 'next-reason' && card) {
          const n = (card.items || []).length;
          this.state.reasonIdx = n ? (this.state.reasonIdx + 1) % n : 0;
          this._rerenderCard(idx);
          this._spark(e, 'gold', 0.9);
          this._haptic('light');
        } else if (act === 'toggle-coupon') {
          const id = btn.dataset.id;
          if (this.state.serverCoupons) {
            const c = this.state.serverCoupons.find((x) => x.id === id);
            if (c && c.status === 'done') return;
            if (c) c.status = c.status === 'active' ? 'available' : 'active';
            this._rerenderCard(idx);
            if (c && c.status === 'active') {
              this._spark(e, 'gold', 1.25);
              this._haptic('success');
            }
          } else {
            const nowUsed = !this.state.coupons[id];
            this.state.coupons[id] = nowUsed;
            writeStore(STORAGE_COUPONS, this.state.coupons);
            this._rerenderCard(idx);
            if (nowUsed) { this._spark(e, 'gold', 1.25); this._haptic('success'); }
          }
          this._send('coupon', { id }, { queueIfOffline: true });
        } else if (act === 'next-comfort' && card) {
          const n = (card.items || []).length;
          this.state.comfortIdx = nextNonRepeating(this.state.comfortIdx, n);
          this._rerenderCard(idx);
          this._spark(e, 'rose', 1.0);
          this._haptic('soft');
        } else if (act === 'toggle-promise' && card) {
          const pi = Number(btn.dataset.idx);
          const cur = !!(this.state.promises[pi] || this.state.promises[String(pi)]);
          const nextLit = !cur;
          this.state.promises[String(pi)] = nextLit;
          this._rerenderCard(idx);
          const items = card.items || [];
          const allLit = items.every((_, i) => this.state.promises[i] || this.state.promises[String(i)]);
          this._spark(e, allLit ? 'gold' : 'mint', allLit ? 1.45 : 0.85);
          this._haptic(allLit ? 'success' : 'light');
          this._send('promise', { idx: pi, lit: nextLit, text: items[pi] || '', all_lit: allLit });
        } else if (act === 'send-wish') {
          const text = (this.state.wishDraft || '').trim();
          if (!text) {
            const inp = slide && slide.querySelector('.wish-input');
            if (inp) { inp.focus(); inp.classList.add('shake'); setTimeout(() => inp.classList.remove('shake'), 400); }
            this._haptic('light');
            return;
          }
          this.state.wishSent = true;
          this.state.wishDraft = '';
          this.state.wishStatusNote = card.sentText || '';
          // Оптимистично добавляем в локальный список
          this.state.wishes = [{ text, status: 'new', admin_reply: '' }].concat(this.state.wishes).slice(0, 12);
          writeStore(STORAGE_WISHES, this.state.wishes);
          this._rerenderCard(idx);
          this._spark(e, 'gold', 1.6);
          this._haptic('success');
          this._send('wish', { text }, { queueIfOffline: true });
        } else if (act === 'reset-wish') {
          this.state.wishSent = false;
          this._rerenderCard(idx);
          this._haptic('light');
        } else if (act === 'send-pulse') {
          this.state.hugs += 1;
          writeStore(STORAGE_HUGS, this.state.hugs);
          this._rerenderCard(idx);
          const fresh = this.track.children[idx].querySelector('.pulse-btn');
          if (fresh) {
            fresh.classList.add('beating');
            setTimeout(() => fresh.classList.remove('beating'), 550);
          }
          this._spark(e, 'rose', 1.25);
          this._haptic('medium');
          this._send('pulse', { total: this.state.hugs });
        } else if (act === 'close-deck') {
          this.close();
        }
      });

      window.addEventListener('keydown', (e) => {
        if (!this.isOpen) return;
        if (document.activeElement && document.activeElement.tagName === 'INPUT') {
          if (e.key === 'Enter') {
            const sendBtn = this.track.children[this.index] && this.track.children[this.index].querySelector('[data-action="send-wish"]');
            if (sendBtn) sendBtn.click();
          }
          return;
        }
        if (e.key === 'ArrowRight') this.goTo(this.index + 1);
        else if (e.key === 'ArrowLeft') this.goTo(this.index - 1);
        else if (e.key === 'Escape') this.close();
      });

      let drag = null;
      this.viewport.addEventListener('pointerdown', (e) => {
        if (!this.isOpen || e.target.closest('input, textarea')) return;
        drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: 0, locked: false, horizontal: false, t0: performance.now() };
      });
      this.viewport.addEventListener('pointermove', (e) => {
        if (!drag || e.pointerId !== drag.id) return;
        const dx = e.clientX - drag.x0;
        const dy = e.clientY - drag.y0;
        if (!drag.locked && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) {
          drag.locked = true;
          drag.horizontal = Math.abs(dx) > Math.abs(dy) * 1.15;
          if (drag.horizontal) this.track.style.transition = 'none';
        }
        if (!drag.horizontal) return;
        drag.dx = dx;
        const w = Math.max(1, this.viewport.clientWidth);
        const atEdge = (this.index === 0 && dx > 0) || (this.index === this.cards.length - 1 && dx < 0);
        const damp = atEdge ? 0.28 : 1;
        const pct = -this.index * 100 + ((dx * damp) / w) * 100;
        this.track.style.transform = `translate3d(${pct.toFixed(2)}%, 0, 0)`;
      });
      const finishDrag = (e) => {
        if (!drag || e.pointerId !== drag.id) return;
        const wasH = drag.horizontal;
        const dx = drag.dx;
        const dt = Math.max(1, performance.now() - drag.t0);
        drag = null;
        if (!wasH) return;
        if (Math.abs(dx) > 12) {
          suppressClick = true;
          setTimeout(() => { suppressClick = false; }, 100);
        }
        this.track.style.transition = '';
        const w = Math.max(1, this.viewport.clientWidth);
        const fast = Math.abs(dx) / dt > 0.35 && Math.abs(dx) > 24;
        if ((dx < -w * 0.2 || (fast && dx < 0)) && this.index < this.cards.length - 1) this.goTo(this.index + 1);
        else if ((dx > w * 0.2 || (fast && dx > 0)) && this.index > 0) this.goTo(this.index - 1);
        else this._syncUI(true);
      };
      this.viewport.addEventListener('pointerup', finishDrag);
      this.viewport.addEventListener('pointercancel', finishDrag);
    }
  }

  return { Deck, esc, nextNonRepeating, renderCardInner };
});
