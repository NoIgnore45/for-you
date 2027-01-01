/**
 * Геометрия и 3D-поля яркости:
 *  • Сердце — плотная, ровная, симметричная мозаика без дырок (чёткий контур как на видео).
 *  • Ореол — симметричное круглое облако читаемых зелёных слов с аккуратным отступом от сердца.
 *  • Ёлка — 7 пышных ярусов с чистым силуэтом (без рваных висящих краёв) и правильным шагом букв.
 * Чистые функции без DOM — тестируются в Node (см. tests/shapes.test.js).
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

  /** Плавный детерминированный 2D-шум [0..1] */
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
  function textStream(words, stripSpaces) {
    const raw = words.join(stripSpaces ? '' : ' ') + (stripSpaces ? '' : ' ');
    const chars = Array.from(stripSpaces ? raw.replace(/\s+/g, '') : raw);
    let i = 0;
    return () => chars[i++ % chars.length];
  }

  /**
   * Неявное уравнение классического пышного сердца: <= 0 внутри.
   * Ось Y чуть сжата (1.06), чтобы доли были округлыми и гармоничными, как на видео.
   */
  function heartImplicit(X, Y) {
    const ys = Y * 1.06;
    const a = X * X + ys * ys - 1;
    return a * a * a - X * X * ys * ys * ys;
  }

  /**
   * Сердце (сплошная плотная мозаика без пробелов и дыр) +
   * симметричный округлый ореол из читаемых зелёных слов с чистым зазором вокруг сердца.
   * @returns {{heart: Array, halo: Array}}
   */
  function sampleHeart({ cx, cy, width, cellW, cellH, tileStep, words, rand }) {
    const k = 1.14 / (width / 2);
    const nextHeart = textStream(words, true);   // без пробелов — идеально ровный силуэт!
    const nextHalo = textStream(words, false);
    const heart = [];
    const halo = [];

    // 1. Само сердце — плотная ювелирная квадратная сетка (чёткий контур без дырок)
    const step = tileStep || Math.min(cellW, cellH);
    const halfSpan = width * 0.54;
    const hCols = Math.ceil(halfSpan / step);
    const hRows = Math.ceil(halfSpan / step);

    for (let r = -hRows; r <= hRows; r++) {
      const y = cy + r * step;
      for (let c = -hCols; c <= hCols; c++) {
        const x = cx + c * step;
        const X = (x - cx) * k;
        const Y = -(y - cy) * k + 0.1;
        const f = heartImplicit(X, Y);
        if (f > 0) continue;

        const ch = nextHeart();
        // 3D-выпуклость (0 у края, ~1 в центре долей) + огранка кристалла
        const depth = Math.min(1, Math.pow(Math.max(0, -f), 0.34) * 1.25);
        const facet = fbm2(X * 6.2 + 2.7, Y * 6.2 - 1.9);
        heart.push({
          x, y, ch,
          isTile: true,
          nx: X / 1.14,
          ny: (Y - 0.1) / 1.14,
          depth,
          facet,
        });
      }
    }

    // 2. Зелёный ореол — симметричный ровный круг/овал вокруг сердца с аккуратным зазором!
    const haloR = width * 0.74;
    const cols = Math.ceil(haloR / cellW);
    const rows = Math.ceil(haloR / cellH);

    for (let r = -rows; r <= rows; r++) {
      const y = cy + r * cellH;
      for (let c = -cols; c <= cols; c++) {
        const x = cx + c * cellW;
        const X = (x - cx) * k;
        const Y = -(y - cy) * k + 0.1;

        // Чёткий тёмный зазор (1.10x) вокруг красного сердца — зелёные буквы НЕ залезают на контур!
        if (heartImplicit(X / 1.1, Y / 1.1) <= 0) continue;

        // Симметричная мягкая внешняя граница (круг/скруглённый ромб, без вытянутых «ушей»!)
        const dx = (x - cx) / haloR;
        const dy = (y - cy) / (haloR * 1.04);
        const dist = Math.hypot(dx, dy);
        // Едва заметная органичная кромка (±6%), строго симметричная по общему силуэту
        const edgeLimit = 0.94 + 0.08 * (fbm2(dx * 3.2 + 5.1, dy * 3.2 - 2.3) - 0.5);
        if (dist > edgeLimit) continue;

        const ch = nextHalo();
        if (ch === ' ') continue;

        // Мягкое затухание яркости к краям и деликатные «облака» яркости внутри ореола
        const radialFade = Math.max(0, 1 - Math.pow(dist / edgeLimit, 2.2));
        const cloud = 0.35 + 0.65 * fbm2(dx * 3.8 + 1.4, dy * 5.2 - 3.7);
        const ring = Math.min(1, radialFade * cloud * 1.25);
        if (ring < 0.12) continue;

        halo.push({
          x, y, ch,
          isTile: false,
          ring,
        });
      }
    }

    return { heart, halo };
  }

  /**
   * Силуэт пышной 7-ярусной ёлки с аккуратными округлыми лапами (без рваных хвостов внизу).
   * @param {number} u     0 (верхушка) … 1 (основание)
   * @param {number} dxn   смещение от оси, нормированное на полуширину
   * @param {number} tiers число ярусов (обычно 7)
   * @returns {{tier:number, r:number, edge:number, tuft:number}|null}
   */
  function treeShape(u, dxn, tiers) {
    if (u < 0 || u > 1.02) return null;
    const ad = Math.abs(dxn);
    let best = null;

    for (let k = 0; k < tiers; k++) {
      const frac = k / Math.max(1, tiers - 1);
      const start = frac * 0.74;
      const end = 0.19 + frac * 0.81;
      if (u < start) continue;

      const wb = 0.25 + 0.75 * Math.pow(frac, 0.88);
      const ws = k === 0 ? 0.025 : wb * 0.22;
      const span = Math.max(1e-6, end - start);

      const rad = Math.min(ad / wb, 1);
      const isLast = k === tiers - 1;
      // На нижнем ярусе кромка мягче, чтобы внизу не было «бахромы» из одиночных букв
      const scallopAmp = isLast ? 0.008 : 0.013;
      const scallop =
        scallopAmp * Math.sin(dxn * (14 + k * 2.2) + k * 4.3) +
        (scallopAmp * 0.45) * Math.sin(dxn * (28 + k * 2.8) - k * 1.9);
      const droop = (isLast ? 0.012 : 0.036) * Math.pow(rad, 1.9);
      const endEff = Math.min(1.0, end - 0.016 + droop + scallop);
      if (u > endEff) continue;

      const rRaw = Math.min(1, (u - start) / span);
      let hw = ws + (wb - ws) * Math.pow(rRaw, k === 0 ? 0.85 : 1.05);
      hw *= 1 + 0.055 * Math.sin(u * 44 + k * 3.7) * Math.pow(rRaw, 0.5);

      if (ad <= hw) {
        const r = Math.min(1, (u - start) / Math.max(1e-6, endEff - start));
        const edge = Math.min(1, ad / Math.max(1e-6, hw));
        const tuft = fbm2(dxn * 6.2 + k * 2.7, u * 15.0 - k * 1.3);
        best = { tier: k, r, edge, tuft };
      }
    }
    return best;
  }

  /** Пышная ёлка, заполненная словами с 3D-атрибутами веток */
  function sampleTree({ cx, top, bottom, halfWidth, cellW, cellH, words, rand, tiers = 7, dropout = 0.02 }) {
    const next = textStream(words, false);
    const out = [];
    const h = bottom - top;
    const cols = Math.ceil((halfWidth * 1.08) / cellW);
    const rows = Math.ceil((h * 1.02) / cellH);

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
