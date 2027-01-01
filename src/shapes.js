/**
 * Геометрия и 3D-поля яркости: разбивает сердце и ёлку на плотную сетку символов.
 * Чистые функции без DOM — их можно тестировать в Node (см. tests/).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LoveShapes = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /** Детерминированный ГПСЧ (Mulberry32) */
  function rng(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** Плавный детерминированный 2D-шум [0..1] для органичных пучков хвои и облаков ореола */
  function hash2(ix, iy) {
    let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263);
    n = (n ^ (n >>> 13)) >>> 0;
    n = Math.imul(n, 1274126177) >>> 0;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }

  function noise2(x, y) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const a = hash2(ix, iy);
    const b = hash2(ix + 1, iy);
    const c = hash2(ix, iy + 1);
    const d = hash2(ix + 1, iy + 1);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  }

  /** Фрактальный шум (2 октавы) */
  function fbm2(x, y) {
    return noise2(x, y) * 0.65 + noise2(x * 2.13 + 17.3, y * 2.13 - 9.7) * 0.35;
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
   * Сердце с 3D-глубиной + читаемый «ореол» из зелёных слов вокруг.
   * Ореол фильтруется связными облаками шума, чтобы читались целые слова.
   * @returns {{heart: Array, halo: Array}}
   */
  function sampleHeart({ cx, cy, width, cellW, cellH, words, rand }) {
    const k = 1.16 / (width / 2);
    const nextHeart = textStream(words);
    const nextHalo = textStream(words.slice().reverse());
    const heart = [];
    const halo = [];
    const ext = width * 0.86;
    const cols = Math.ceil(ext / cellW);
    const rows = Math.ceil(ext / cellH);

    for (let r = -rows; r <= rows; r++) {
      const y = cy + r * cellH;
      for (let c = -cols; c <= cols; c++) {
        const x = cx + c * cellW;
        const X = (x - cx) * k;
        const Y = -(y - cy) * k + 0.11;
        const f = heartImplicit(X, Y);

        if (f <= 0) {
          const ch = nextHeart();
          if (ch === ' ') continue;
          // 3D-выпуклость (0 у края, ~1 в центре долей сердца)
          const depth = Math.min(1, Math.pow(Math.max(0, -f), 0.36) * 1.18);
          // Огранка / кристалличность для перелива как на видео
          const facet = fbm2(X * 5.2 + 3.1, Y * 5.2 - 2.4);
          heart.push({
            x, y, ch,
            nx: X / 1.16,
            ny: (Y - 0.11) / 1.16,
            depth,
            facet,
          });
          continue;
        }

        // Ореол: аккуратная изумрудная оболочка вокруг сердца из читаемых фраз
        let sc = 0;
        if (heartImplicit(X / 1.13, Y / 1.13) <= 0) sc = 1.0;
        else if (heartImplicit(X / 1.26, Y / 1.26) <= 0) sc = 0.65;
        else if (heartImplicit(X / 1.38, Y / 1.38) <= 0) sc = 0.34;
        if (!sc) continue;

        // Связный шум (вытянут по горизонтали, чтобы слова шли строчками, а не отдельными буквами)
        const patch = fbm2(X * 2.4 + 7.4, Y * 4.6 - 3.2);
        const threshold = 0.96 - sc * 0.64;
        if (patch > threshold) {
          const ch = nextHalo();
          if (ch === ' ') continue;
          const intensity = Math.min(1, ((patch - threshold) / (1 - threshold + 0.15)) * sc);
          halo.push({
            x,
            y,
            ch,
            ring: Math.max(0.25, intensity),
          });
        }
      }
    }
    return { heart, halo };
  }

  /**
   * Силуэт пышной многоярусной ёлки с естественными волнистыми лапами.
   * @param {number} u     0 (верхушка) … 1 (основание)
   * @param {number} dxn   смещение от оси, нормированное на полуширину
   * @param {number} tiers число ярусов (обычно 7)
   * @returns {{tier:number, r:number, edge:number, tuft:number}|null}
   */
  function treeShape(u, dxn, tiers) {
    if (u < 0 || u > 1.04) return null;
    const ad = Math.abs(dxn);
    let best = null;

    for (let k = 0; k < tiers; k++) {
      const frac = k / Math.max(1, tiers - 1);
      const start = frac * 0.74;
      const end = 0.19 + frac * 0.81;
      if (u < start) continue;

      // Ширина яруса: от узкой вершины к пышному основанию
      const wb = 0.25 + 0.75 * Math.pow(frac, 0.86);
      const ws = k === 0 ? 0.025 : wb * 0.2;
      const span = Math.max(1e-6, end - start);

      // Провисающий, волнистый край лап (мягкий — без оторванных одиночных букв)
      const rad = Math.min(ad / wb, 1);
      const scallop =
        0.015 * Math.sin(dxn * (15 + k * 2.5) + k * 4.3) +
        0.008 * Math.sin(dxn * (34 + k * 3.1) - k * 1.9);
      const droop = (k === tiers - 1 ? 0.022 : 0.045) * Math.pow(rad, 1.85);
      const endEff = Math.min(1.01, end - 0.018 + droop + scallop);
      if (u > endEff) continue;

      const rRaw = Math.min(1, (u - start) / span);
      // Вогнуто-выпуклая форма хвойного яруса
      let hw = ws + (wb - ws) * Math.pow(rRaw, k === 0 ? 0.85 : 1.08);
      // Лёгкая природная неровность боковых ветвей
      hw *= 1 + 0.075 * Math.sin(u * 48 + k * 3.7) * Math.pow(rRaw, 0.5)
        + 0.04 * Math.cos(u * 92 - k * 2.1);

      if (ad <= hw) {
        const r = Math.min(1, (u - start) / Math.max(1e-6, endEff - start));
        const edge = Math.min(1, ad / Math.max(1e-6, hw));
        // Текстура пучков хвои (светлые гребни ветвей и тени между ними)
        const tuft = fbm2(dxn * 6.5 + k * 2.7, u * 16.0 - k * 1.3);
        // Берём самый верхний перекрывающий ярус (ближе к зрителю)
        best = { tier: k, r, edge, tuft };
      }
    }
    return best;
  }

  /** Пышная ёлка, заполненная словами с 3D-атрибутами веток */
  function sampleTree({ cx, top, bottom, halfWidth, cellW, cellH, words, rand, tiers = 7, dropout = 0.025 }) {
    const next = textStream(words);
    const out = [];
    const h = bottom - top;
    const cols = Math.ceil((halfWidth * 1.12) / cellW);
    const rows = Math.ceil((h * 1.05) / cellH);

    for (let r = 0; r <= rows; r++) {
      const y = top + r * cellH;
      const u = (y - top) / h;
      for (let c = -cols; c <= cols; c++) {
        const x = cx + c * cellW;
        const dxn = (x - cx) / halfWidth;
        const s = treeShape(u, dxn, tiers);
        if (!s) continue;
        const ch = next();
        if (ch === ' ' || rand() < dropout) continue;
        out.push({
          x, y, ch,
          tier: s.tier,
          r: s.r,
          edge: s.edge,
          tuft: s.tuft,
          u,
          dxn,
        });
      }
    }
    return out;
  }

  return { rng, noise2, fbm2, textStream, heartImplicit, sampleHeart, treeShape, sampleTree };
});
