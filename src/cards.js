/**
 * Интерактивная колода красивых стеклянных карточек для Лизы.
 * Поддерживает 7 уникальных типов карточек, свайпы пальцем/мышью, клавиши ←/→/Esc,
 * сохранение активированных купонов и «тепла» в localStorage.
 * Чистые хелперы экспортируются для Node-тестов (см. tests/cards.test.js).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LoveCards = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const STORAGE_COUPONS = 'liza_coupons_v1';
  const STORAGE_HUGS = 'liza_hugs_v1';

  /** Экранирование HTML */
  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /** Выбирает следующий индекс без немедленного повтора */
  function nextNonRepeating(current, length, randFn) {
    if (length <= 1) return 0;
    const r = typeof randFn === 'function' ? randFn() : Math.random();
    const step = 1 + Math.floor(r * (length - 1));
    return (current + step) % length;
  }

  /** Безопасное чтение JSON из localStorage */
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
    } catch (e) { /* приватный режим / квота */ }
  }

  /** Рендер HTML-содержимого для каждого типа карточки */
  function renderCardInner(card, state) {
    const tag = `<div class="card-tag">${esc(card.tag || '')}</div>`;
    const title = `<h2 class="card-title">${esc(card.title || '')}</h2>`;
    const sub = card.subtitle ? `<p class="card-sub">${esc(card.subtitle)}</p>` : '';

    switch (card.type) {
      case 'letter': {
        const body = (card.paragraphs || []).map((p) => `<p class="letter-p">${esc(p)}</p>`).join('');
        return (
          `${tag}` +
          `<div class="letter-seal" aria-hidden="true"><span>♥</span></div>` +
          `${title}` +
          `<div class="letter-body">${body}</div>` +
          (card.signature ? `<div class="letter-sign">${esc(card.signature)}</div>` : '')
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
        const used = state.coupons || {};
        const list = (card.items || []).map((c) => {
          const isUsed = !!used[c.id];
          return (
            `<button type="button" class="coupon${isUsed ? ' used' : ''}" data-action="toggle-coupon" data-id="${esc(c.id)}">` +
              `<span class="coupon-ico">${esc(c.icon || '🎟️')}</span>` +
              `<span class="coupon-info">` +
                `<span class="coupon-name">${esc(c.title)}</span>` +
                `<span class="coupon-desc">${esc(c.desc)}</span>` +
              `</span>` +
              `<span class="coupon-stamp">${isUsed ? '✓ ждёт тебя' : 'взять'}</span>` +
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
        const count = items.filter((_, i) => lit[i]).length;
        const rows = items.map((text, i) => (
          `<button type="button" class="promise${lit[i] ? ' lit' : ''}" data-action="toggle-promise" data-idx="${i}">` +
            `<span class="promise-star" aria-hidden="true">${lit[i] ? '✦' : '✧'}</span>` +
            `<span class="promise-text">${esc(text)}</span>` +
          `</button>`
        )).join('');
        return (
          `${tag}${title}${sub}` +
          `<div class="promise-list">${rows}</div>` +
          `<div class="promise-foot">зажжено звёзд: <b>${count}</b> из ${items.length}</div>`
        );
      }

      case 'wish': {
        const sent = !!state.wishSent;
        return (
          `${tag}${title}${sub}` +
          `<div class="wish-orb${sent ? ' sent' : ''}" aria-hidden="true"><div class="wish-flame"></div></div>` +
          (sent
            ? `<div class="wish-done">` +
                `<div class="wish-done-title">${esc(card.sentTitle || 'Желание отправлено ✨')}</div>` +
                `<p class="wish-done-text">${esc(card.sentText || '')}</p>` +
                `<button type="button" class="wish-again" data-action="reset-wish">загадать ещё одно</button>` +
              `</div>`
            : `<div class="wish-form">` +
                `<input type="text" class="wish-input" maxlength="120" placeholder="${esc(card.placeholder || 'твоё желание…')}" value="${esc(state.wishDraft || '')}">` +
                `<button type="button" class="card-cta" data-action="send-wish">${esc(card.button || '✨ отправить к звёздам')}</button>` +
              `</div>`)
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
        reasonIdx: 0,
        comfortIdx: 0,
        coupons: readStore(STORAGE_COUPONS, {}),
        promises: {},
        wishSent: false,
        wishDraft: '',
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
        // Форсируем пересчёт, чтобы последующие переходы снова были плавными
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

      // Клик по затемнённому фону вокруг карточки закрывает колоду
      this.el.addEventListener('click', (e) => {
        if (e.target === this.el) this.close();
      });

      // Интерактивные действия внутри карточек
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

        if (act === 'next-reason' && card) {
          const n = (card.items || []).length;
          this.state.reasonIdx = n ? (this.state.reasonIdx + 1) % n : 0;
          this._rerenderCard(idx);
          this._spark(e, 'gold', 0.9);
          this._haptic('light');
        } else if (act === 'toggle-coupon') {
          const id = btn.dataset.id;
          const nowUsed = !this.state.coupons[id];
          this.state.coupons[id] = nowUsed;
          writeStore(STORAGE_COUPONS, this.state.coupons);
          this._rerenderCard(idx);
          if (nowUsed) {
            this._spark(e, 'gold', 1.25);
            this._haptic('success');
          } else {
            this._haptic('light');
          }
        } else if (act === 'next-comfort' && card) {
          const n = (card.items || []).length;
          this.state.comfortIdx = nextNonRepeating(this.state.comfortIdx, n);
          this._rerenderCard(idx);
          this._spark(e, 'rose', 1.0);
          this._haptic('soft');
        } else if (act === 'toggle-promise' && card) {
          const pi = Number(btn.dataset.idx);
          this.state.promises[pi] = !this.state.promises[pi];
          this._rerenderCard(idx);
          const allLit = (card.items || []).every((_, i) => this.state.promises[i]);
          this._spark(e, allLit ? 'gold' : 'mint', allLit ? 1.45 : 0.85);
          this._haptic(allLit ? 'success' : 'light');
        } else if (act === 'send-wish') {
          this.state.wishSent = true;
          this.state.wishDraft = '';
          this._rerenderCard(idx);
          this._spark(e, 'gold', 1.5);
          this._haptic('success');
        } else if (act === 'reset-wish') {
          this.state.wishSent = false;
          this._rerenderCard(idx);
          this._haptic('light');
        } else if (act === 'send-pulse') {
          this.state.hugs += 1;
          writeStore(STORAGE_HUGS, this.state.hugs);
          this._rerenderCard(idx);
          // Перезапуск анимации всплеска на кнопке
          const fresh = this.track.children[idx].querySelector('.pulse-btn');
          if (fresh) {
            fresh.classList.add('beating');
            setTimeout(() => fresh.classList.remove('beating'), 550);
          }
          this._spark(e, 'rose', 1.25);
          this._haptic('medium');
        } else if (act === 'close-deck') {
          this.close();
        }
      });

      // Клавиатура на ПК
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

      // Свайп пальцем / мышью с живым смещением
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
