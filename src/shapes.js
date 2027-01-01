/**
 * Геометрия: разбивает сердце и ёлку на сетку символов.
 * Чистые функции без DOM — их можно тестировать в Node (см. tests/).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LoveShapes = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /** Детерминированный ГПСЧ, чтобы картинка была одинаковой при каждом запуске */
  function rng(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** Бесконечный поток символов из списка слов */
  function textStream(words) {
    const chars = Array.from(words.join(' ') + ' ');
    let i = 0;
    return () => chars[i++ % chars.length];
  }

  /** Неявное уравнение сердца: <= 0 внутри */
  function heartImplicit(X, Y) {
    const a = X * X + Y * Y - 1;
    return a * a * a - X * X * Y * Y * Y;
  }

  /**
   * Сердце + «ореол» из зелёных слов вокруг.
   * @returns {{heart: Array, halo: Array}}
   */
  function sampleHeart({ cx, cy, width, cellW, cellH, words, rand }) {
    const k = 1.14 / (width / 2);
    const nextHeart = textStream(words);
    const nextHalo = textStream(words.slice().reverse());
    const heart = [];
    const halo = [];
    const ext = width * 0.82;
    const cols = Math.ceil(ext / cellW);
    const rows = Math.ceil(ext / cellH);
    const rings = [[1.12, 0.8], [1.28, 0.42], [1.45, 0.15]];

    for (let r = -rows; r <= rows; r++) {
      const y = cy + r * cellH;
      for (let c = -cols; c <= cols; c++) {
        const x = cx + c * cellW;
        const X = (x - cx) * k;
        const Y = -(y - cy) * k + 0.12;
        if (heartImplicit(X, Y) <= 0) {
          const ch = nextHeart();
          if (ch === ' ') continue;
          heart.push({ x, y, ch, nx: X / 1.14, ny: (Y - 0.12) / 1.14 });
          continue;
        }
        let ring = 0;
        for (const [sc, pr] of rings) {
          if (heartImplicit(X / sc, Y / sc) <= 0) { ring = pr; break; }
        }
        if (ring && rand() < ring) {
          let ch = nextHalo();
          if (ch === ' ') ch = nextHalo();
          if (ch === ' ') continue;
          halo.push({
            x: x + (rand() - 0.5) * cellW * 0.5,
            y: y + (rand() - 0.5) * cellH * 0.3,
            ch,
            ring,
          });
        }
      }
    }
    return { heart, halo };
  }

  /**
   * Силуэт ёлки из ярусов с «провисающими» рваными краями.
   * @param {number} u   0 (верх) … 1 (низ)
   * @param {number} dxn смещение от оси, нормированное на полуширину
   * @returns {{tier:number, r:number}|null} r — позиция внутри яруса (1 = нижний край)
   */
  function treeShape(u, dxn, tiers) {
    const ad = Math.abs(dxn);
    for (let k = 0; k < tiers; k++) {
      const start = k * (0.75 / (tiers - 1));
      const end = 0.2 + k * (0.8 / (tiers - 1));
      if (u < start) continue;
      const wb = 0.32 + (0.68 * k) / (tiers - 1);
      const ws = k === 0 ? 0.03 : wb * 0.22;
      const endEff = end - 0.03
        + 0.075 * Math.pow(Math.min(ad / wb, 1), 2.2)
        + 0.018 * Math.sin(dxn * 23 + k * 5.1)
        + 0.012 * Math.sin(dxn * 57 + k * 2.3);
      if (u > endEff) continue;
      const r = Math.min(1, (u - start) / (end - start));
      let hw = ws + (wb - ws) * Math.pow(r, k === 0 ? 0.8 : 1.3);
      hw *= 1 + 0.05 * Math.sin(u * 60 + k * 3);
      if (ad <= hw) {
        return { tier: k, r: Math.min(1, (u - start) / Math.max(1e-6, endEff - start)) };
      }
    }
    return null;
  }

  /** Ёлка, заполненная символами */
  function sampleTree({ cx, top, bottom, halfWidth, cellW, cellH, words, rand, tiers = 6, dropout = 0.05 }) {
    const next = textStream(words);
    const out = [];
    const h = bottom - top;
    const cols = Math.ceil((halfWidth * 1.1) / cellW);
    const rows = Math.ceil((h * 1.08) / cellH);
    for (let r = 0; r <= rows; r++) {
      const y = top + r * cellH;
      const u = (y - top) / h;
      for (let c = -cols; c <= cols; c++) {
        const x = cx + c * cellW;
        const s = treeShape(u, (x - cx) / halfWidth, tiers);
        if (!s) continue;
        const ch = next();
        if (ch === ' ' || rand() < dropout) continue;
        out.push({ x, y, ch, tier: s.tier, r: s.r, u });
      }
    }
    return out;
  }

  return { rng, textStream, heartImplicit, sampleHeart, treeShape, sampleTree };
});
