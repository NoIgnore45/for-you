/**
 * Главная сцена: объёмное сердце из слов → пышная ёлка → золотая звёздная спираль → звезда → послание.
 * Спрайтовый блум + RGB-морфинг через золотую искру + живая подсветка веток от спирали + тач-искры.
 */
(function () {
  'use strict';

  const CFG = window.LOVE_CONFIG || {};
  const Shapes = window.LoveShapes;
  const TAU = Math.PI * 2;
  const MONO = '"JetBrains Mono", ui-monospace, "SF Mono", Menlo, Consolas, monospace';

  /* ---------- Таймлайн (секунды) ---------- */
  const T = {
    title: 0.2,
    codeShow: 0.3,
    gather: 0.55, gatherDur: 1.35, gatherSpread: 1.0,
    beat: [2.9, 4.55],
    morph: 4.65, morphDur: 1.55, morphSpread: 1.55,
    topHeart: 6.0,
    glow: [8.1, 9.2],
    spiral: [9.35, 12.45],
    shine: 13.15,
    outro: 15.6, outroDur: 1.65,
    heartBack: 16.35,
    message: 16.65,
    replay: 20.5,
  };
  const CODE_TIMES = [0.55, 1.8, 3.0, 4.65, 5.65, 7.4, 8.1, 9.35, 12.45, 13.15, 14.6];

  /* ---------- Математика и цвета ---------- */
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const prog = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
  const easeOutCubic = (x) => 1 - Math.pow(1 - x, 3);
  const easeInCubic = (x) => x * x * x;
  const easeInOutCubic = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  const easeInOutSine = (x) => -(Math.cos(Math.PI * x) - 1) / 2;
  const easeOutBack = (x) => {
    const c1 = 1.70158, c3 = c1 + 1;
    return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
  };

  /** Перевод HSL (0..360, 0..100, 0..100) в RGB [0..255] для чистого морфинга без грязно-фиолетового */
  function hslToRgb(h, s, l) {
    const H = (((h % 360) + 360) % 360) / 360;
    const S = clamp(s, 0, 100) / 100;
    const L = clamp(l, 0, 100) / 100;
    if (S === 0) { const v = Math.round(L * 255); return [v, v, v]; }
    const q = L < 0.5 ? L * (1 + S) : L + S - L * S;
    const p = 2 * L - q;
    const hue = (t) => {
      let x = t;
      if (x < 0) x += 1;
      if (x > 1) x -= 1;
      if (x < 1 / 6) return p + (q - p) * 6 * x;
      if (x < 1 / 2) return q;
      if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6;
      return p;
    };
    return [Math.round(hue(H + 1 / 3) * 255), Math.round(hue(H) * 255), Math.round(hue(H - 1 / 3) * 255)];
  }

  /* ---------- Предрендер спрайтов свечения (60 FPS блум) ---------- */
  function makeGlowSprite(size, stops) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    const r = size / 2;
    const grad = g.createRadialGradient(r, r, 0, r, r, r);
    for (const [pos, color] of stops) grad.addColorStop(pos, color);
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    return c;
  }

  function makeStarSprite(size, coreColor, glowColor) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    const r = size / 2;
    const grad = g.createRadialGradient(r, r, 0, r, r, r);
    grad.addColorStop(0, coreColor);
    grad.addColorStop(0.28, glowColor);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);

    // Четырёхлучевой блик
    g.fillStyle = coreColor;
    g.beginPath();
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      const nx = a + Math.PI / 2;
      const mid = a + Math.PI / 4;
      const R = r * 0.92;
      if (k === 0) g.moveTo(r + Math.cos(a) * R, r + Math.sin(a) * R);
      g.quadraticCurveTo(r + Math.cos(mid) * R * 0.1, r + Math.sin(mid) * R * 0.1, r + Math.cos(nx) * R, r + Math.sin(nx) * R);
    }
    g.closePath();
    g.fill();
    return c;
  }

  const SPRITES = {
    gold: makeGlowSprite(64, [[0, 'rgba(255,248,215,1)'], [0.22, 'rgba(255,212,115,0.75)'], [0.55, 'rgba(255,155,40,0.22)'], [1, 'rgba(255,120,20,0)']]),
    mint: makeGlowSprite(64, [[0, 'rgba(225,255,245,0.95)'], [0.28, 'rgba(72,245,190,0.5)'], [0.65, 'rgba(20,180,130,0.14)'], [1, 'rgba(10,120,90,0)']]),
    rose: makeGlowSprite(64, [[0, 'rgba(255,235,242,0.95)'], [0.28, 'rgba(255,80,130,0.55)'], [0.65, 'rgba(210,20,75,0.14)'], [1, 'rgba(160,0,40,0)']]),
    starGold: makeStarSprite(48, 'rgba(255,252,235,1)', 'rgba(255,195,85,0.45)'),
    starMint: makeStarSprite(48, 'rgba(240,255,250,1)', 'rgba(95,245,200,0.4)'),
  };

  /* ---------- Telegram ---------- */
  const tg = window.Telegram && window.Telegram.WebApp;
  if (tg) {
    try {
      tg.ready();
      tg.expand();
      tg.setHeaderColor && tg.setHeaderColor('#000000');
      tg.setBackgroundColor && tg.setBackgroundColor('#000000');
      tg.disableVerticalSwipes && tg.disableVerticalSwipes();
    } catch (e) { /* вне Telegram — игнорируем */ }
  }
  function haptic(kind) {
    if (!CFG.haptics || !tg || !tg.HapticFeedback) return;
    try {
      if (kind === 'success') tg.HapticFeedback.notificationOccurred('success');
      else tg.HapticFeedback.impactOccurred(kind);
    } catch (e) { /* noop */ }
  }
  const EVENTS = [
    [2.98, 'light'], [3.2, 'light'], [3.88, 'light'], [4.1, 'light'],
    [6.1, 'soft'], [13.25, 'success'], [16.65, 'soft'],
  ];

  /* ---------- DOM ---------- */
  const canvas = document.getElementById('scene');
  const ctx = canvas.getContext('2d');
  const titleEl = document.getElementById('title');
  const codeEl = document.getElementById('code');
  const messageEl = document.getElementById('message');
  const replayEl = document.getElementById('replay');

  const codeLines = CFG.code || [];
  const codeTimes = codeLines.map((_, i) => (CODE_TIMES[i] != null ? CODE_TIMES[i] : 14.6 + (i - 10) * 0.4));
  const code = new window.CodePanel(codeEl, { file: CFG.codeFile || 'wish.ts', lines: codeLines, times: codeTimes });
  messageEl.innerHTML = (CFG.message || [])
    .map((line, i) => `<p style="transition-delay:${(i * 0.65).toFixed(2)}s">${line.replace(/</g, '&lt;')}</p>`)
    .join('');
  const titleChars = Array.from(CFG.title || '');

  /* ---------- Состояние ---------- */
  const params = new URLSearchParams(location.search);
  const seek = parseFloat(params.get('t')) || 0;
  const speed = parseFloat(params.get('speed')) || 1;
  const paused = params.get('pause') === '1';

  let W = 0, H = 0, dpr = 1;
  let L = null;          // раскладка
  let P = [];            // частицы-символы (сердце ↔ ёлка)
  let bgStars = [];      // фоновые далёкие звёздочки
  let fairyLights = [];  // огоньки-звёздочки на ветках ёлки
  let ribbonDust = [];   // объёмное облако золотой пыльцы вдоль спирали
  let sparks = [];       // динамические искры (от кометы, взрыва звезды, касаний)
  let ripples = [];      // волны света от касания экрана
  let t0 = 0, prevNow = 0, hiddenAt = 0, lastT = -1, titleN = -1;
  let starBurstDone = false;

  /* ---------- 3D-палитра ---------- */
  function heartColor(p, rand) {
    // Яркое ювелирное 3D-сердце как на видео: верх и центр сияют жемчужно-розовым,
    // тело — сочный неоновый кармин-малина, нижний край — глубокий рубин
    const upper = clamp((p.ny + 0.35) / 1.15, 0, 1);
    const specL = Math.exp(-((p.nx + 0.32) * (p.nx + 0.32) * 3.0 + (p.ny - 0.36) * (p.ny - 0.36) * 3.0));
    const specR = Math.exp(-((p.nx - 0.3) * (p.nx - 0.3) * 3.4 + (p.ny - 0.34) * (p.ny - 0.34) * 3.4)) * 0.85;
    const specC = Math.exp(-(p.nx * p.nx * 3.2 + (p.ny - 0.14) * (p.ny - 0.14) * 2.8)) * 0.9;
    const highlight = clamp(specL + specR + specC + (p.facet - 0.45) * 0.35, 0, 1.25);

    const h = 345 - highlight * 8 + (rand() - 0.5) * 8;
    const s = clamp(96 - Math.pow(highlight, 1.35) * 58, 14, 98);
    const l = clamp(34 + upper * 22 + p.depth * 18 + Math.pow(highlight, 1.1) * 42 + (p.facet - 0.5) * 14, 30, 98);
    const bloom = (highlight > 0.62 && rand() < 0.32) ? 1 : 0;
    return { rgb: hslToRgb(h, s, l), bloom };
  }

  function haloColor(p, rand) {
    const h = 158 + (rand() - 0.5) * 14;
    const s = 62 + rand() * 14;
    const l = 42 + p.ring * 32 + (rand() - 0.5) * 10;
    return { rgb: hslToRgb(h, s, l), bloom: 0 };
  }

  function treeColor(p, rand) {
    // Объёмное освещение ярусов: под верхними лапами — глубокая тень, на гребнях и кончиках — лунно-изумрудный иней
    const edgeRim = Math.pow(p.edge, 1.45);
    const boughTip = Math.pow(p.r, 1.35);
    const ridge = clamp(boughTip * 0.58 + edgeRim * 0.34 + p.tuft * 0.42, 0, 1.25);

    // Иней / светлые акценты на гребнях ветвей
    if ((ridge > 0.92 && rand() < 0.55) || (p.r > 0.86 && rand() < 0.35)) {
      const h = 152 + (rand() - 0.5) * 12;
      const s = 38 + rand() * 20;
      const l = clamp(78 + rand() * 18, 76, 96);
      return { rgb: hslToRgb(h, s, l), hi: 1, bloom: rand() < 0.18 ? 1 : 0 };
    }

    // Основная хвоя: от глубокого тёмно-изумрудного в глубине до сочного мятно-зелёного снаружи
    const h = 160 + (rand() - 0.5) * 14 - edgeRim * 6;
    const s = clamp(56 + p.tuft * 18 + rand() * 10, 42, 84);
    const l = clamp(10 + ridge * 46 + (rand() - 0.5) * 9, 9, 70);
    return { rgb: hslToRgb(h, s, l), hi: ridge > 0.7 ? 0.5 : 0, bloom: 0 };
  }

  /* ---------- Раскладка и построение сцены ---------- */
  function build() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';

    const titleRect = titleEl.getBoundingClientRect();
    const codeRect = codeEl.getBoundingClientRect();
    const areaTop = Math.max(titleRect.bottom, 48) + 8;
    const areaBottom = Math.max(areaTop + 260, codeRect.top - 10);
    const areaH = areaBottom - areaTop;
    const cx = W / 2;

    // Более мелкий и чёткий шрифт => вдвое выше плотность и ювелирная детализация
    const fs = clamp(Math.min(W, areaH * 0.72) / 56, 5.4, 9.5);
    const cellW = fs * 0.58;
    const cellH = fs * 0.78;
    const rand = Shapes.rng(20270101);
    const words = CFG.words && CFG.words.length ? CFG.words : ['я тебя люблю'];

    const heartW = Math.min(W * 0.56, areaH * 0.56);
    const heartCy = areaTop + areaH * 0.5;
    const hs = Shapes.sampleHeart({ cx, cy: heartCy, width: heartW, cellW, cellH, words, rand });

    const heartSize = clamp(fs * 3.8, 22, 34);
    const treeH = Math.min(areaH - heartSize * 1.45, W * 1.32);
    const treeTop = areaTop + (areaH - treeH) / 2 + heartSize * 0.58;
    const treeBottom = treeTop + treeH - heartSize * 0.15;
    const treeHalf = Math.min(W * 0.41, treeH * 0.43);
    const tree = Shapes.sampleTree({
      cx, top: treeTop, bottom: treeBottom, halfWidth: treeHalf,
      cellW, cellH, words, rand, tiers: 7, dropout: 0.02,
    });

    // Финальный кадр: ёлка плавно приподнимается, оставляя место для текста
    const pivot = treeTop - heartSize * 1.15;
    const groupH = treeBottom + treeH * 0.04 - pivot;
    const targetTop = Math.max(40, H * 0.065);
    const targetBottom = H * 0.65;

    L = {
      cx, fs, cellW, cellH, heartW, heartCy, heartSize, treeTop, treeBottom, treeHalf,
      outroScale: Math.min(1, (targetBottom - targetTop) / groupH),
      outroPivotY: pivot,
      outroTargetY: targetTop,
    };

    buildParticles(hs, tree, rand);
    buildBgStars(rand);
    buildFairyLights(tree, rand);
    buildRibbonDust(rand);
  }

  function buildParticles(hs, tree, rand) {
    const A = hs.heart.map((p) => {
      const c = heartColor(p, rand);
      return { ...p, rgb: c.rgb, a: 0.96, bloomA: c.bloom, hi: 0 };
    }).concat(hs.halo.map((p) => {
      const c = haloColor(p, rand);
      return { ...p, rgb: c.rgb, a: 0.28 + p.ring * 0.64, bloomA: 0, hi: 0 };
    }));
    const B = tree.map((p) => {
      const tc = treeColor(p, rand);
      return { ...p, rgb: tc.rgb, hi: tc.hi, bloomB: tc.bloom, a: 0.95 };
    });

    A.sort((p, q) => p.y - q.y || p.x - q.x);
    B.sort((p, q) => p.y - q.y || p.x - q.x);

    P = [];
    if (!A.length || !B.length) return;
    const aBig = A.length >= B.length;
    const big = aBig ? A : B;
    const small = aBig ? B : A;
    const mapSmall = new Int32Array(big.length).fill(-1);
    for (let i = 0; i < small.length; i++) {
      const j = small.length === 1 ? 0 : Math.round((i * (big.length - 1)) / (small.length - 1));
      mapSmall[j] = i;
    }

    const span = Math.max(1, L.treeBottom - L.treeTop);
    for (let j = 0; j < big.length; j++) {
      let si = mapSmall[j];
      let smallVisible = true;
      if (si < 0) {
        si = Math.min(small.length - 1, Math.floor((j * small.length) / big.length));
        smallVisible = false;
      }
      const a = aBig ? big[j] : small[si];
      const b = aBig ? small[si] : big[j];
      const aVis = aBig ? true : smallVisible;
      const bVis = aBig ? smallVisible : true;

      // Стартовая точка разлёта чуть за пределами экрана — красивый прилёт из глубины
      const ang = rand() * TAU;
      const dist = Math.hypot(W, H) * (0.35 + rand() * 0.35);
      P.push({
        ax: a.x, ay: a.y, bx: b.x, by: b.y,
        sx: L.cx + Math.cos(ang) * dist,
        sy: L.heartCy + Math.sin(ang) * dist,
        chA: a.ch, chB: b.ch,
        rA: a.rgb[0], gA: a.rgb[1], bA: a.rgb[2],
        rB: b.rgb[0], gB: b.rgb[1], bB: b.rgb[2],
        alA: aVis ? a.a : 0, alB: bVis ? b.a : 0,
        bloomA: aVis ? (a.bloomA || 0) : 0,
        bloomB: bVis ? (b.bloomB || 0) : 0,
        hi: b.hi || 0,
        u: b.u != null ? b.u : clamp((b.y - L.treeTop) / span, 0, 1),
        dG: rand() * T.gatherSpread,
        dM: clamp((b.y - L.treeTop) / span, 0, 1) * T.morphSpread * 0.78 + rand() * T.morphSpread * 0.22,
        ph: rand() * TAU,
        tw: 0.7 + rand() * 2.8,
      });
    }
  }

  function buildBgStars(rand) {
    bgStars = [];
    const count = 68;
    for (let i = 0; i < count; i++) {
      bgStars.push({
        x: rand() * W,
        y: rand() * H,
        r: 0.5 + rand() * 1.15,
        vy: -(2.5 + rand() * 6),
        vx: (rand() - 0.5) * 3,
        ph: rand() * TAU,
        tw: 0.8 + rand() * 2.4,
        warm: rand() < 0.38,
        a: 0.14 + rand() * 0.34,
      });
    }
  }

  function buildFairyLights(tree, rand) {
    fairyLights = [];
    if (!tree.length) return;
    // ~34 деликатных мерцающих огонька, встроенных в хвойные лапы
    const target = 34;
    const step = Math.max(1, Math.floor(tree.length / target));
    for (let i = Math.floor(step / 2); i < tree.length; i += step) {
      const p = tree[i];
      if (p.u < 0.08) continue;
      fairyLights.push({
        x: p.x + (rand() - 0.5) * L.cellW * 2,
        y: p.y + (rand() - 0.5) * L.cellH,
        size: 5.5 + rand() * 6.5,
        ph: rand() * TAU,
        tw: 1.4 + rand() * 2.2,
        kind: rand() < 0.65 ? 'gold' : 'mint',
      });
    }
  }

  function buildRibbonDust(rand) {
    ribbonDust = [];
    // 820 пылинок вдоль 3D-спирали — создают воздушный, живой золотой шлейф как на видео
    const count = 820;
    for (let i = 0; i < count; i++) {
      const u = i / count + (rand() - 0.5) * 0.004;
      const spread = (rand() * rand()) * 11 + 0.8; // концентрируются к центру ленты
      const ang = rand() * TAU;
      ribbonDust.push({
        u: clamp(u, 0, 1),
        ox: Math.cos(ang) * spread,
        oy: Math.sin(ang) * spread * 0.72,
        size: 1.6 + rand() * 4.4,
        ph: rand() * TAU,
        tw: 2.2 + rand() * 4.5,
        bright: rand() < 0.16,
      });
    }
  }

  /* ---------- Спираль вокруг ёлки ---------- */
  /** Точка на 3D-спирали: u = 0 (низ) … 1 (верхушка под сердцем) */
  function helix(u) {
    const y = lerp(L.treeBottom - L.fs * 0.4, L.treeTop - L.fs * 0.45, u);
    const maxR = Math.min(L.treeHalf * 0.88, W / 2 - 18);
    const r = lerp(maxR, L.fs * 0.38, Math.pow(u, 0.9));
    const ang = u * 3.15 * TAU + 0.95;
    return {
      x: L.cx + Math.sin(ang) * r,
      y: y + Math.cos(ang) * r * 0.13,
      z: Math.cos(ang), // > 0 спереди ёлки, < 0 сзади
    };
  }

  /* ---------- Отрисовка слоёв ---------- */
  function heartBeat(t) {
    if (t < T.beat[0] || t > T.beat[1]) return 1;
    const local = (t - T.beat[0]) % 0.9;
    const thump = Math.exp(-Math.pow(local - 0.08, 2) / 0.0024) + 0.58 * Math.exp(-Math.pow(local - 0.3, 2) / 0.0024);
    return 1 + 0.068 * thump;
  }

  function drawBackdrop(t) {
    // Глубокий бархатный фон с едва заметной атмосферой, подстраивающейся под сцену
    const g = easeOutCubic(prog(t, T.gather, T.gather + T.gatherDur + T.gatherSpread));
    const m = prog(t, T.morph, T.morph + T.morphDur + T.morphSpread);
    const glow = easeInOutCubic(prog(t, T.glow[0], T.glow[1]));
    const sp = prog(t, T.spiral[0], T.spiral[1]);

    ctx.fillStyle = '#010103';
    ctx.fillRect(0, 0, W, H);

    // Фоновые мерцающие звёздочки
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < bgStars.length; i++) {
      const s = bgStars[i];
      const x = ((s.x + s.vx * t) % W + W) % W;
      const y = ((s.y + s.vy * t) % H + H) % H;
      const tw = 0.45 + 0.55 * Math.sin(t * s.tw + s.ph);
      const al = s.a * tw;
      ctx.fillStyle = s.warm ? `rgba(255,225,175,${al.toFixed(3)})` : `rgba(180,245,235,${al.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x, y, s.r, 0, TAU);
      ctx.fill();
    }

    // Объёмное свечение позади сердца и ёлки
    if (m < 1) {
      const beat = heartBeat(t);
      const rHeart = L.heartW * 1.15 * beat;
      ctx.globalAlpha = 0.24 * g * (1 - m);
      ctx.drawImage(SPRITES.rose, L.cx - rHeart, L.heartCy - rHeart, rHeart * 2, rHeart * 2);
      // Изумрудная аура ореола
      const rHalo = L.heartW * 1.05;
      ctx.globalAlpha = 0.1 * g * (1 - m);
      ctx.drawImage(SPRITES.mint, L.cx - rHalo, L.heartCy - rHalo, rHalo * 2, rHalo * 2);
    }
    if (m > 0) {
      const cy = (L.treeTop + L.treeBottom) * 0.52;
      const rt = (L.treeBottom - L.treeTop) * 0.78;
      ctx.globalAlpha = (0.09 + 0.11 * glow) * m;
      ctx.drawImage(SPRITES.mint, L.cx - rt, cy - rt, rt * 2, rt * 2);
      if (sp > 0) {
        ctx.globalAlpha = 0.08 * sp;
        ctx.drawImage(SPRITES.gold, L.cx - rt * 0.85, cy - rt * 0.85, rt * 1.7, rt * 1.7);
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawGlyphs(t) {
    ctx.font = `600 ${L.fs.toFixed(1)}px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const beat = heartBeat(t);
    const glow = easeInOutCubic(prog(t, T.glow[0], T.glow[1]));
    const sp = prog(t, T.spiral[0], T.spiral[1]);
    const headU = sp > 0 ? easeInOutSine(sp) : -1;
    const headPt = sp > 0 && sp < 1 ? helix(headU) : null;
    const inHeart = t < T.morph;

    // Слой мягкого блума под самыми яркими бликовыми буквами
    const bloomList = [];

    for (let i = 0; i < P.length; i++) {
      const p = P[i];
      let x, y, al, r, g, b, ch, bloom = 0;

      if (inHeart) {
        const gs = T.gather + p.dG;
        const k = easeOutCubic(prog(t, gs, gs + T.gatherDur));
        if (k <= 0) continue;
        x = lerp(p.sx, p.ax, k);
        y = lerp(p.sy, p.ay, k);
        x = L.cx + (x - L.cx) * beat;
        y = L.heartCy + (y - L.heartCy) * beat;
        al = p.alA * Math.min(1, k * 2.4);
        // Лёгкий перелив граней и вспышка при прилёте
        const arrive = (1 - k) * 0.7;
        const shimmer = 1 + 0.08 * Math.sin(t * p.tw + p.ph) + (beat - 1) * 2.2;
        r = clamp(lerp(p.rA * shimmer, 255, arrive), 0, 255);
        g = clamp(lerp(p.gA * shimmer, 235, arrive), 0, 255);
        b = clamp(lerp(p.bA * shimmer, 240, arrive), 0, 255);
        ch = p.chA;
        if (p.bloomA && k > 0.7) bloom = 1; // розовый блик
      } else {
        const ms = T.morph + p.dM;
        const q = prog(t, ms, ms + T.morphDur);
        const e = easeInOutCubic(q);

        // Квадратичная траектория: собираемся к стволу, затем ветви плавно раскрываются
        const c1x = L.cx + (p.bx - L.cx) * 0.08;
        const c1y = p.by;
        const k0 = (1 - e) * (1 - e), k1 = 2 * (1 - e) * e, k2 = e * e;
        x = k0 * p.ax + k1 * c1x + k2 * p.bx;
        y = k0 * p.ay + k1 * c1y + k2 * p.by;

        al = lerp(p.alA, p.alB, e);
        // Чистый RGB-переход + тёплая золотистая искра в середине морфинга (никакого фиолетового!)
        const goldFlash = Math.sin(e * Math.PI);
        const gf = goldFlash * goldFlash * 0.42;
        r = lerp(p.rA, p.rB, e) + (255 - lerp(p.rA, p.rB, e)) * gf;
        g = lerp(p.gA, p.gB, e) + (215 - lerp(p.gA, p.gB, e)) * gf;
        b = lerp(p.bA, p.bB, e) + (120 - lerp(p.bA, p.bB, e)) * gf * 0.6;

        // Мерцание хвои после fir.glow()
        if (e > 0.5 && glow > 0) {
          const tw = Math.sin(t * p.tw + p.ph);
          const boost = glow * (p.hi ? 24 + 28 * tw : 6 + 10 * tw) * e;
          r += boost * 0.75;
          g += boost;
          b += boost * 0.85;
        }

        // Живое тёплое освещение веток от летящей золотой кометы
        if (headPt && e > 0.8) {
          const dx = x - headPt.x, dy = y - headPt.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < 3200) {
            const w = Math.exp(-d2 / 900) * 0.85;
            r = lerp(r, 255, w);
            g = lerp(g, 232, w * 0.9);
            b = lerp(b, 145, w * 0.6);
          }
        }

        // Лёгкая волна света от касания экрана пользователем
        if (ripples.length && e > 0.8) {
          for (let k = 0; k < ripples.length; k++) {
            const rp = ripples[k];
            const d = Math.hypot(x - rp.x, y - rp.y);
            const band = Math.exp(-Math.pow((d - rp.rad) / 22, 2)) * rp.life;
            if (band > 0.02) {
              r = lerp(r, 255, band * 0.7);
              g = lerp(g, 230, band * 0.65);
              b = lerp(b, 160, band * 0.45);
            }
          }
        }

        ch = e < 0.5 ? p.chA : p.chB;
        if (p.bloomB && e > 0.85 && glow > 0.2) bloom = 2; // мятный иней-блик
      }

      if (al < 0.025) continue;
      ctx.fillStyle = `rgba(${clamp(r, 0, 255) | 0},${clamp(g, 0, 255) | 0},${clamp(b, 0, 255) | 0},${al.toFixed(2)})`;
      ctx.fillText(ch, x, y);
      if (bloom) bloomList.push(x, y, bloom);
    }

    // Деликатный блум поверх ярких бликовых символов
    if (bloomList.length) {
      ctx.globalCompositeOperation = 'lighter';
      const sz = L.fs * 2.5;
      for (let i = 0; i < bloomList.length; i += 3) {
        const bx = bloomList[i], by = bloomList[i + 1], kind = bloomList[i + 2];
        ctx.globalAlpha = kind === 1 ? 0.16 : 0.14 * glow;
        ctx.drawImage(kind === 1 ? SPRITES.rose : SPRITES.mint, bx - sz / 2, by - sz / 2, sz, sz);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  /** Мерцающие «огоньки гирлянды» в ветках ёлки */
  function drawFairyLights(t) {
    const glow = easeInOutCubic(prog(t, T.glow[0], T.glow[1]));
    if (glow <= 0.01) return;
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < fairyLights.length; i++) {
      const f = fairyLights[i];
      const pulse = Math.pow(0.5 + 0.5 * Math.sin(t * f.tw + f.ph), 2.6);
      const a = glow * (0.12 + 0.62 * pulse);
      if (a < 0.04) continue;
      const sz = f.size * (0.85 + 0.45 * pulse);
      ctx.globalAlpha = a;
      ctx.drawImage(f.kind === 'gold' ? SPRITES.starGold : SPRITES.starMint, f.x - sz / 2, f.y - sz / 2, sz, sz);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  /** Объёмная золотая спираль: 3-слойная световая лента + облако мерцающей звёздной пыльцы */
  function drawSpiral(t, front) {
    const sp = prog(t, T.spiral[0], T.spiral[1]);
    if (sp <= 0) return;
    const head = easeInOutSine(sp);
    const done = sp >= 1;
    const steps = 320;
    const maxI = Math.floor(steps * head);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Собираем непрерывные сегменты (спереди или сзади ёлки) для гладких световых линий
    const segments = [];
    let seg = null;
    for (let i = 0; i <= maxI; i++) {
      const u = i / steps;
      const pt = helix(u);
      if ((pt.z > 0) === front) {
        if (!seg) { seg = []; segments.push(seg); }
        seg.push({ x: pt.x, y: pt.y, u });
      } else {
        seg = null;
      }
    }

    const baseA = front ? 1.0 : 0.26;
    const passes = [
      { width: front ? 11.5 : 8.0, color: `rgba(255,155,40,${(0.14 * baseA).toFixed(3)})` },
      { width: front ? 5.2 : 3.6, color: `rgba(255,205,95,${(0.32 * baseA).toFixed(3)})` },
      { width: front ? 1.9 : 1.2, color: `rgba(255,248,210,${(0.78 * baseA).toFixed(3)})` },
    ];

    // Отрисовываем плавно с затуханием у самого начала (u < 0.08) и у верхушки
    for (const pass of passes) {
      ctx.lineWidth = pass.width;
      for (const s of segments) {
        if (s.length < 2) continue;
        // Основная часть сегмента
        const startIdx = s[0].u < 0.08 ? Math.min(s.length - 1, 10) : 0;
        if (startIdx > 0) {
          for (let j = 1; j <= startIdx; j++) {
            const fade = clamp(s[j].u / 0.08, 0, 1);
            ctx.globalAlpha = fade;
            ctx.strokeStyle = pass.color;
            ctx.beginPath();
            ctx.moveTo(s[j - 1].x, s[j - 1].y);
            ctx.lineTo(s[j].x, s[j].y);
            ctx.stroke();
          }
          ctx.globalAlpha = 1;
        }
        if (startIdx < s.length - 1) {
          ctx.strokeStyle = pass.color;
          ctx.beginPath();
          ctx.moveTo(s[startIdx].x, s[startIdx].y);
          for (let j = startIdx + 1; j < s.length; j++) ctx.lineTo(s[j].x, s[j].y);
          ctx.stroke();
        }
      }
    }

    // Объёмная золотая пыльца вокруг спирали (спрайты — быстро и воздушно!)
    for (let i = 0; i < ribbonDust.length; i++) {
      const d = ribbonDust[i];
      if (d.u > head) break;
      const pt = helix(d.u);
      if ((pt.z > 0) !== front) continue;

      const trail = done ? 0.72 : 0.42 + 0.58 * Math.exp(-(head - d.u) * 8);
      const edgeFade = clamp(d.u / 0.07, 0, 1);
      const shimmer = 0.42 + 0.58 * Math.sin(t * d.tw + d.ph);
      const a = trail * edgeFade * shimmer * (front ? 0.92 : 0.25);
      if (a < 0.05) continue;

      const driftX = Math.sin(t * 1.1 + d.ph) * 1.4;
      const driftY = Math.cos(t * 0.9 + d.ph) * 1.2;
      const px = pt.x + d.ox + driftX;
      const py = pt.y + d.oy + driftY;
      const sz = d.size * (d.bright ? 2.4 : 1.55);

      ctx.globalAlpha = a;
      ctx.drawImage(d.bright ? SPRITES.starGold : SPRITES.gold, px - sz / 2, py - sz / 2, sz, sz);
    }

    // Сияющая «голова кометы» во время подъёма спирали
    if (!done) {
      const hp = helix(head);
      if ((hp.z > 0) === front) {
        ctx.globalAlpha = 0.95;
        ctx.drawImage(SPRITES.gold, hp.x - 24, hp.y - 24, 48, 48);
        ctx.globalAlpha = 1;
        ctx.drawImage(SPRITES.starGold, hp.x - 16, hp.y - 16, 32, 32);
      }
    }

    ctx.restore();
  }

  /* ---------- Динамические искры ---------- */
  function spawnSpark(x, y, z, power, kind) {
    const a = Math.random() * TAU;
    const v = (14 + Math.random() * 52) * power;
    sparks.push({
      x, y, z,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - 14 * power,
      life: 0.55 + Math.random() * 0.85,
      maxLife: 1.4,
      r: 2.2 + Math.random() * 3.8,
      kind: kind || 'gold',
    });
  }

  function updateSparks(t, dt) {
    const sp = prog(t, T.spiral[0], T.spiral[1]);
    if (sp > 0 && sp < 1) {
      const pt = helix(easeInOutSine(sp));
      for (let i = 0; i < 4; i++) spawnSpark(pt.x, pt.y, pt.z, 0.95, 'gold');
    } else if (sp >= 1 && Math.random() < dt * 18) {
      const pt = helix(Math.random());
      spawnSpark(pt.x, pt.y, pt.z, 0.45, 'gold');
    }

    // Одноразовый салют звёздной пыли при вспышке звезды heart.shine()
    if (t >= T.shine + 0.15 && !starBurstDone && t < T.shine + 1.5) {
      starBurstDone = true;
      const sx = L.cx, sy = L.treeTop - L.heartSize * 0.54;
      for (let i = 0; i < 42; i++) spawnSpark(sx, sy, 1, 1.35, i % 4 === 0 ? 'rose' : 'gold');
    }

    for (let i = 0; i < sparks.length; i++) {
      const s = sparks[i];
      s.life -= dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= Math.pow(0.45, dt);
      s.vy += 18 * dt;
    }
    sparks = sparks.filter((s) => s.life > 0);
    if (sparks.length > 420) sparks.splice(0, sparks.length - 420);

    // Обновляем тач-волны
    for (let i = 0; i < ripples.length; i++) {
      ripples[i].rad += 185 * dt;
      ripples[i].life -= dt * 1.15;
    }
    ripples = ripples.filter((r) => r.life > 0);
  }

  function drawSparks() {
    if (!sparks.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < sparks.length; i++) {
      const s = sparks[i];
      const a = clamp(s.life / 0.75, 0, 1) * (s.z > 0 ? 1 : 0.38);
      if (a < 0.03) continue;
      const sprite = s.kind === 'rose' ? SPRITES.rose : (s.r > 4.6 ? SPRITES.starGold : SPRITES.gold);
      const sz = s.r * 2.2;
      ctx.globalAlpha = a;
      ctx.drawImage(sprite, s.x - sz / 2, s.y - sz / 2, sz, sz);
    }
    ctx.restore();
  }

  /* ---------- Объёмное сердце и небесная звезда на верхушке ---------- */
  const HEART_PTS = [];
  for (let i = 0; i <= 140; i++) {
    const a = (i / 140) * TAU;
    HEART_PTS.push([
      (16 * Math.pow(Math.sin(a), 3)) / 16,
      (-(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) - 2.5) / 16,
    ]);
  }

  function drawHeart(x, y, size, alpha, glow, glint) {
    ctx.save();
    // Мягкий внешний ореол за сердцем
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha * (0.35 + 0.35 * glow);
    const haloR = size * 3.1;
    ctx.drawImage(SPRITES.rose, x - haloR, y - haloR, haloR * 2, haloR * 2);
    ctx.globalCompositeOperation = 'source-over';

    ctx.translate(x, y);
    ctx.scale(size, size);
    ctx.beginPath();
    HEART_PTS.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
    ctx.closePath();

    // Бархатно-рубиновый объёмный градиент
    const g = ctx.createRadialGradient(-0.34, -0.36, 0.04, -0.05, -0.08, 1.38);
    g.addColorStop(0, '#ffd4dc');
    g.addColorStop(0.24, '#ff5978');
    g.addColorStop(0.62, '#e01642');
    g.addColorStop(0.88, '#9b0426');
    g.addColorStop(1, '#680018');
    ctx.globalAlpha = alpha;
    ctx.fillStyle = g;
    ctx.fill();

    // Нежный тёплый контровой свет по краю
    ctx.strokeStyle = 'rgba(255,175,195,0.38)';
    ctx.lineWidth = 0.06;
    ctx.stroke();

    // Глянцевый блик на левой доле
    ctx.fillStyle = 'rgba(255,255,255,0.48)';
    ctx.beginPath();
    ctx.ellipse(-0.42, -0.42, 0.23, 0.11, -0.58, 0, TAU);
    ctx.fill();

    // Второй мягкий блик на правой доле
    ctx.fillStyle = 'rgba(255,210,220,0.22)';
    ctx.beginPath();
    ctx.ellipse(0.36, -0.36, 0.14, 0.08, 0.55, 0, TAU);
    ctx.fill();

    ctx.restore();

    // Крошечная звёздочка-искра внутри сердца в финале (как на кадре f_014!)
    if (glint > 0.02) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha * glint * 0.85;
      const gsz = size * 1.45;
      ctx.drawImage(SPRITES.starGold, x - gsz / 2, y - gsz / 2, gsz, gsz);
      ctx.restore();
    }
  }

  function drawStar(x, y, R, a, flash) {
    if (a <= 0.001 || R <= 0.1) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // Широкое золотое сияние
    const gr = R * (3.6 + flash * 4.5);
    const g = ctx.createRadialGradient(x, y, 0, x, y, gr);
    g.addColorStop(0, `rgba(255,245,210,${0.85 * a})`);
    g.addColorStop(0.22, `rgba(255,200,95,${0.38 * a})`);
    g.addColorStop(0.55, `rgba(255,145,40,${0.12 * a})`);
    g.addColorStop(1, 'rgba(255,120,20,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, gr, 0, TAU);
    ctx.fill();

    // Изящные анаморфные лучи вспышки (вертикальный длиннее, как на видео)
    const rayAlpha = (0.35 + 0.65 * flash) * a;
    const rays = [
      [0, 1, R * (3.8 + flash * 6.5), 1.7],
      [1, 0, R * (2.6 + flash * 5.2), 1.5],
    ];
    for (const [dx, dy, len, thick] of rays) {
      const lg = ctx.createLinearGradient(x - dx * len, y - dy * len, x + dx * len, y + dy * len);
      lg.addColorStop(0, 'rgba(255,220,145,0)');
      lg.addColorStop(0.45, `rgba(255,235,180,${(rayAlpha * 0.6).toFixed(3)})`);
      lg.addColorStop(0.5, `rgba(255,255,240,${rayAlpha.toFixed(3)})`);
      lg.addColorStop(0.55, `rgba(255,235,180,${(rayAlpha * 0.6).toFixed(3)})`);
      lg.addColorStop(1, 'rgba(255,220,145,0)');
      ctx.fillStyle = lg;
      if (dx) ctx.fillRect(x - len, y - thick / 2, len * 2, thick);
      else ctx.fillRect(x - thick / 2, y - len, thick, len * 2);
    }

    // Вторичные диагональные лучи (45°)
    const rDiag = R * 0.56;
    ctx.fillStyle = `rgba(255,235,185,${(0.62 * a).toFixed(3)})`;
    ctx.beginPath();
    for (let k = 0; k < 4; k++) {
      const ang = (k * Math.PI) / 2 + Math.PI / 4;
      const nx = ang + Math.PI / 2;
      const mid = ang + Math.PI / 4;
      if (k === 0) ctx.moveTo(x + Math.cos(ang) * rDiag, y + Math.sin(ang) * rDiag);
      ctx.quadraticCurveTo(x + Math.cos(mid) * rDiag * 0.14, y + Math.sin(mid) * rDiag * 0.14, x + Math.cos(nx) * rDiag, y + Math.sin(nx) * rDiag);
    }
    ctx.closePath();
    ctx.fill();

    // Главная четырёхлучевая звезда
    ctx.fillStyle = `rgba(255,252,238,${a.toFixed(3)})`;
    ctx.beginPath();
    for (let k = 0; k < 4; k++) {
      const ang = (k * Math.PI) / 2 - Math.PI / 2;
      const nx = ang + Math.PI / 2;
      const mid = ang + Math.PI / 4;
      const rx = k % 2 === 0 ? R * 1.32 : R * 0.96; // чуть вытянута вверх-вниз, как рождественская звезда
      const rnx = (k + 1) % 2 === 0 ? R * 1.32 : R * 0.96;
      if (k === 0) ctx.moveTo(x + Math.cos(ang) * rx, y + Math.sin(ang) * rx);
      ctx.quadraticCurveTo(x + Math.cos(mid) * R * 0.12, y + Math.sin(mid) * R * 0.12, x + Math.cos(nx) * rnx, y + Math.sin(nx) * rnx);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawTop(t) {
    const appear = prog(t, T.topHeart, T.topHeart + 0.9);
    if (appear <= 0) return;
    const x = L.cx;
    const y = L.treeTop - L.heartSize * 0.54;
    const glow = easeInOutCubic(prog(t, T.glow[0], T.glow[1]));

    let hsc = easeOutBack(appear);
    if (t >= T.heartBack) hsc = easeOutBack(prog(t, T.heartBack, T.heartBack + 0.7));
    else if (t >= T.shine) hsc *= 1 - easeInCubic(prog(t, T.shine, T.shine + 0.35));
    const pulse = 1 + 0.065 * Math.pow(Math.max(0, Math.sin(t * 3.1)), 8);
    const glint = t >= T.heartBack ? 0.55 + 0.45 * Math.sin(t * 3.5) : 0;
    if (hsc > 0.001) drawHeart(x, y, L.heartSize * 0.5 * hsc * pulse, Math.min(1, appear * 2), glow, glint);

    if (t >= T.shine + 0.08 && t < T.heartBack + 0.7) {
      const grow = easeOutBack(prog(t, T.shine + 0.08, T.shine + 0.65));
      const fade = 1 - prog(t, T.heartBack, T.heartBack + 0.6);
      const flash = Math.exp(-Math.pow(t - (T.shine + 0.42), 2) / 0.065);
      drawStar(x, y, L.heartSize * 0.56 * grow * (1 + 0.06 * Math.sin(t * 6.5)), fade, flash);
    }
  }

  function render(t) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    // Фоновое звёздное небо (не масштабируется при финальном подъёме)
    drawBackdrop(t);

    // Основная сцена (масштабируется и плавно поднимается в финале)
    const o = easeInOutCubic(prog(t, T.outro, T.outro + T.outroDur));
    const s = lerp(1, L.outroScale, o);
    const shift = lerp(0, L.outroTargetY - L.outroPivotY, o);
    ctx.save();
    ctx.translate(L.cx, L.outroPivotY + shift);
    ctx.scale(s, s);
    ctx.translate(-L.cx, -L.outroPivotY);

    drawSpiral(t, false);
    drawGlyphs(t);
    drawFairyLights(t);
    drawSpiral(t, true);
    drawSparks();
    drawTop(t);
    ctx.restore();
  }

  function updateDom(t) {
    const n = t < T.title ? 0 : clamp(Math.floor((t - T.title) / 0.09) + 1, 0, titleChars.length);
    if (n !== titleN) { titleEl.textContent = titleChars.slice(0, n).join(''); titleN = n; }
    titleEl.classList.toggle('hide', t >= T.outro);
    codeEl.classList.toggle('show', t >= T.codeShow && t < T.outro);
    code.update(t);
    messageEl.classList.toggle('show', t >= T.message);
    replayEl.classList.toggle('show', t >= T.replay);
  }

  function fireEvents(t) {
    for (const [et, kind] of EVENTS) if (lastT < et && t >= et && t - et < 0.5) haptic(kind);
    lastT = t;
  }

  function frame(now) {
    const dt = paused ? 0 : Math.min(0.05, ((now - prevNow) / 1000) * speed);
    prevNow = now;
    const t = paused ? seek : ((now - t0) / 1000) * speed;
    updateDom(t);
    fireEvents(t);
    if (!paused) updateSparks(t, dt);
    render(t);
    if (!paused) requestAnimationFrame(frame);
  }

  function restart(at) {
    t0 = performance.now() - ((at || 0) * 1000) / speed;
    prevNow = performance.now();
    sparks = [];
    ripples = [];
    lastT = -1;
    starBurstDone = (at || 0) > T.shine + 1.5;
  }

  /* ---------- Интерактив: прикосновение запускает искры и световую волну ---------- */
  function onTap(clientX, clientY) {
    const nowT = ((performance.now() - t0) / 1000) * speed;
    const o = easeInOutCubic(prog(nowT, T.outro, T.outro + T.outroDur));
    const s = lerp(1, L.outroScale, o);
    const shift = lerp(0, L.outroTargetY - L.outroPivotY, o);
    // Переводим координаты экрана в координаты сцены
    const sx = (clientX - L.cx) / s + L.cx;
    const sy = (clientY - (L.outroPivotY + shift)) / s + L.outroPivotY;
    for (let i = 0; i < 16; i++) spawnSpark(sx, sy, 1, 0.9, i % 3 === 0 ? 'rose' : 'gold');
    ripples.push({ x: sx, y: sy, rad: 4, life: 1 });
    haptic('light');
  }

  canvas.addEventListener('pointerdown', (e) => onTap(e.clientX, e.clientY));
  replayEl.addEventListener('click', () => { haptic('soft'); restart(0); });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) hiddenAt = performance.now();
    else if (hiddenAt) { t0 += performance.now() - hiddenAt; hiddenAt = 0; }
  });

  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (window.innerWidth !== W || Math.abs(window.innerHeight - H) > 100) build();
    }, 200);
  });

  /* ---------- Старт ---------- */
  function start() {
    build();
    restart(seek);
    if (seek > 0) {
      // При перемотке через ?t= сразу применяем финальные CSS-состояния без задержки transition
      document.body.classList.add('instant');
      updateDom(seek);
      requestAnimationFrame(() => document.body.classList.remove('instant'));
    }
    requestAnimationFrame(frame);
  }
  const fontsReady = document.fonts
    ? Promise.race([
        Promise.all([document.fonts.load('600 12px "JetBrains Mono"'), document.fonts.load('800 20px "Nunito"')]),
        new Promise((r) => setTimeout(r, 1500)),
      ])
    : Promise.resolve();
  fontsReady.then(start, start);
})();
