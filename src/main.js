/**
 * Главная сцена: сердце из слов → ёлка → золотая спираль → звезда → послание.
 * Рендер «без состояния»: каждый кадр вычисляется из времени t,
 * поэтому можно перематывать (?t=12) и менять размер окна на лету.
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
    gather: 0.6, gatherDur: 1.3, gatherSpread: 1.0,
    beat: [2.9, 4.5],
    morph: 4.6, morphDur: 1.5, morphSpread: 1.6,
    topHeart: 6.0,
    glow: [8.2, 9.2],
    spiral: [9.4, 12.4],
    shine: 13.2,
    outro: 15.6, outroDur: 1.6,
    heartBack: 16.4,
    message: 16.6,
    replay: 20.5,
  };
  const CODE_TIMES = [0.6, 1.8, 3.0, 4.6, 5.6, 7.4, 8.2, 9.4, 12.4, 13.2, 14.6];

  /* ---------- Утилиты ---------- */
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
  const EVENTS = [[2.98, 'light'], [3.2, 'light'], [3.88, 'light'], [4.1, 'light'], [6.1, 'soft'], [13.5, 'success'], [16.6, 'soft']];

  /* ---------- DOM ---------- */
  const canvas = document.getElementById('scene');
  const ctx = canvas.getContext('2d');
  const titleEl = document.getElementById('title');
  const codeEl = document.getElementById('code');
  const messageEl = document.getElementById('message');
  const replayEl = document.getElementById('replay');

  const codeLines = CFG.code || [];
  const codeTimes = codeLines.map((_, i) => CODE_TIMES[i] != null ? CODE_TIMES[i] : 14.6 + (i - 10) * 0.4);
  const code = new window.CodePanel(codeEl, { file: CFG.codeFile || 'wish.ts', lines: codeLines, times: codeTimes });
  messageEl.innerHTML = (CFG.message || [])
    .map((line, i) => `<p style="transition-delay:${(i * 0.7).toFixed(1)}s">${line.replace(/</g, '&lt;')}</p>`)
    .join('');
  const titleChars = Array.from(CFG.title || '');

  /* ---------- Состояние ---------- */
  const params = new URLSearchParams(location.search);
  const seek = parseFloat(params.get('t')) || 0;
  const speed = parseFloat(params.get('speed')) || 1;

  let W = 0, H = 0, dpr = 1;
  let L = null;          // раскладка
  let P = [];            // частицы-символы
  let sparks = [];
  let t0 = 0, prevNow = 0, hiddenAt = 0, lastT = -1, titleN = -1;

  /* ---------- Цвета ---------- */
  function heartColor(p, rand) {
    const d = Math.hypot(p.nx + 0.45, p.ny - 0.5);
    const hl = clamp(1 - d / 1.25, 0, 1);
    const dark = clamp(-p.ny - 0.3, 0, 1) * 10;
    return [350 - hl * 12 + (rand() - 0.5) * 8, 88 - hl * 30, 32 + hl * 46 - dark + (rand() - 0.5) * 10];
  }
  function haloColor(p, rand) {
    return [156 + rand() * 12, 55, 42 + rand() * 22];
  }
  function treeColor(p, rand) {
    if ((p.r > 0.8 && rand() < 0.45) || rand() < 0.035) return { c: [150, 40, 80 + rand() * 12], hi: 1 };
    return { c: [162 + (rand() - 0.5) * 14, 62 + rand() * 12, 14 + Math.pow(p.r, 1.3) * 46 + rand() * 12], hi: 0 };
  }

  /* ---------- Раскладка и частицы ---------- */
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
    const areaTop = Math.max(titleRect.bottom, 40) + 10;
    const areaBottom = codeRect.top - 10;
    const areaH = Math.max(200, areaBottom - areaTop);
    const cx = W / 2;

    const fs = clamp(Math.min(W, areaH * 0.75) / 44, 6.5, 12);
    const cellW = fs * 0.6;
    const cellH = fs * 0.82;
    const rand = Shapes.rng(20270101);
    const words = CFG.words && CFG.words.length ? CFG.words : ['я тебя люблю'];

    const heartW = Math.min(W * 0.6, areaH * 0.62);
    const heartCy = areaTop + areaH * 0.5;
    const hs = Shapes.sampleHeart({ cx, cy: heartCy, width: heartW, cellW, cellH, words, rand });

    const heartSize = fs * 3.4;
    const treeH = Math.min(areaH - heartSize * 1.6, W * 1.3);
    const treeTop = areaTop + (areaH - treeH) / 2 + heartSize * 0.6;
    const treeBottom = treeTop + treeH - heartSize * 0.2;
    const treeHalf = Math.min(W * 0.38, treeH * 0.4);
    const tree = Shapes.sampleTree({ cx, top: treeTop, bottom: treeBottom, halfWidth: treeHalf, cellW, cellH, words, rand, tiers: 6, dropout: 0.03 });

    // Финальный кадр: ёлка уменьшается и поднимается, освобождая место для текста
    const pivot = treeTop - heartSize * 1.3;
    const groupH = treeBottom + treeH * 0.05 - pivot;
    const targetTop = Math.max(28, H * 0.05);
    const targetBottom = H * 0.66;

    L = {
      cx, fs, cellW, cellH, heartW, heartCy, heartSize, treeTop, treeBottom, treeHalf,
      outroScale: Math.min(1, (targetBottom - targetTop) / groupH),
      outroPivotY: pivot,
      outroTargetY: targetTop,
    };
    buildParticles(hs, tree, rand);
  }

  function buildParticles(hs, tree, rand) {
    const A = hs.heart.map((p) => ({ ...p, c: heartColor(p, rand), a: 0.95, hi: 0 }))
      .concat(hs.halo.map((p) => ({ ...p, c: haloColor(p, rand), a: 0.3 + p.ring * 0.6, hi: 0 })));
    const B = tree.map((p) => { const tc = treeColor(p, rand); return { ...p, c: tc.c, hi: tc.hi, a: 0.92 }; });
    A.sort((p, q) => p.y - q.y);
    B.sort((p, q) => p.y - q.y);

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
    const span = L.treeBottom - L.treeTop;
    for (let j = 0; j < big.length; j++) {
      let si = mapSmall[j];
      let smallVisible = true;
      if (si < 0) { si = Math.min(small.length - 1, Math.floor((j * small.length) / big.length)); smallVisible = false; }
      const a = aBig ? big[j] : small[si];
      const b = aBig ? small[si] : big[j];
      const aVis = aBig ? true : smallVisible;
      const bVis = aBig ? smallVisible : true;
      P.push({
        ax: a.x, ay: a.y, bx: b.x, by: b.y,
        sx: rand() * W, sy: rand() * H,
        chA: a.ch, chB: b.ch,
        cA: a.c, cB: b.c,
        alA: aVis ? a.a : 0, alB: bVis ? b.a : 0,
        hi: b.hi,
        dG: rand() * T.gatherSpread,
        dM: clamp((b.y - L.treeTop) / span, 0, 1) * T.morphSpread * 0.8 + rand() * T.morphSpread * 0.2,
        ph: rand() * TAU,
        tw: 0.6 + rand() * 2.6,
      });
    }
  }

  /* ---------- Рисование ---------- */
  function heartBeat(t) {
    if (t < T.beat[0] || t > T.beat[1]) return 1;
    const local = (t - T.beat[0]) % 0.9;
    const thump = Math.exp(-Math.pow(local - 0.08, 2) / 0.0025) + 0.55 * Math.exp(-Math.pow(local - 0.3, 2) / 0.0025);
    return 1 + 0.06 * thump;
  }

  function radial(x, y, r, rgb, a) {
    if (a <= 0.001) return;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`);
    g.addColorStop(1, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }

  function drawAmbient(t) {
    const g = easeOutCubic(prog(t, T.gather, T.gather + T.gatherDur + T.gatherSpread));
    const m = prog(t, T.morph, T.morph + T.morphDur + T.morphSpread);
    const glow = easeInOutCubic(prog(t, T.glow[0], T.glow[1]));
    ctx.globalCompositeOperation = 'lighter';
    if (m < 1) radial(L.cx, L.heartCy, L.heartW * 0.85, [255, 40, 90], 0.16 * g * (1 - m) * heartBeat(t));
    if (m > 0) radial(L.cx, (L.treeTop + L.treeBottom) / 2, (L.treeBottom - L.treeTop) * 0.62, [40, 210, 160], (0.05 + 0.08 * glow) * m);
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawGlyphs(t) {
    ctx.font = `600 ${L.fs.toFixed(1)}px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const beat = heartBeat(t);
    const glow = easeInOutCubic(prog(t, T.glow[0], T.glow[1]));
    const inHeart = t < T.morph;

    for (let i = 0; i < P.length; i++) {
      const p = P[i];
      let x, y, al, h, s, l, ch;
      if (inHeart) {
        const gs = T.gather + p.dG;
        const g = easeOutCubic(prog(t, gs, gs + T.gatherDur));
        if (g <= 0) continue;
        x = lerp(p.sx, p.ax, g);
        y = lerp(p.sy, p.ay, g);
        x = L.cx + (x - L.cx) * beat;
        y = L.heartCy + (y - L.heartCy) * beat;
        al = p.alA * Math.min(1, g * 2.5);
        h = p.cA[0]; s = p.cA[1] * g; l = lerp(92, p.cA[2], g);
        ch = p.chA;
      } else {
        const ms = T.morph + p.dM;
        const q = prog(t, ms, ms + T.morphDur);
        const e = easeInOutCubic(q);
        // Квадратичная кривая: сначала к «стволу» на нужной высоте, затем ветка раскрывается
        const c1x = L.cx + (p.bx - L.cx) * 0.1;
        const c1y = p.by;
        const k0 = (1 - e) * (1 - e), k1 = 2 * (1 - e) * e, k2 = e * e;
        x = k0 * p.ax + k1 * c1x + k2 * p.bx;
        y = k0 * p.ay + k1 * c1y + k2 * p.by;
        al = lerp(p.alA, p.alB, e);
        h = lerp(p.cA[0], p.cB[0], e);
        s = lerp(p.cA[1], p.cB[1], e);
        l = lerp(p.cA[2], p.cB[2], e);
        if (e > 0.5) l += (glow * 6 + glow * (p.hi ? 14 : 6) * Math.sin(t * p.tw + p.ph)) * e;
        ch = e < 0.5 ? p.chA : p.chB;
      }
      if (al < 0.02) continue;
      ctx.fillStyle = `hsla(${h | 0},${s | 0}%,${clamp(l, 0, 100) | 0}%,${al.toFixed(2)})`;
      ctx.fillText(ch, x, y);
    }
  }

  /** Точка на спирали вокруг ёлки: u = 0 (низ) … 1 (верх) */
  function helix(u) {
    const y = lerp(L.treeBottom + L.fs, L.treeTop - L.fs * 0.5, u);
    const r = Math.min(lerp(L.treeHalf * 1.0, L.fs * 0.6, u), W / 2 - 8);
    const ang = u * 3.2 * TAU + 0.6;
    return { x: L.cx + Math.sin(ang) * r, y: y + Math.cos(ang) * r * 0.13, z: Math.cos(ang) };
  }

  function drawSpiral(t, front) {
    const sp = prog(t, T.spiral[0], T.spiral[1]);
    if (sp <= 0) return;
    const head = easeInOutSine(sp);
    const done = sp >= 1;
    const steps = 560;
    const n = Math.floor(steps * head);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i <= n; i++) {
      const u = i / steps;
      const pt = helix(u);
      if ((pt.z > 0) !== front) continue;
      const trail = done ? 0.6 : 0.35 + 0.65 * Math.exp(-(head - u) * 10);
      const shimmer = 0.7 + 0.3 * Math.sin(u * 70 - t * 5);
      const a = trail * shimmer * (front ? 1 : 0.3);
      ctx.fillStyle = `rgba(255,190,80,${(a * 0.16).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 3.4, 0, TAU);
      ctx.fill();
      ctx.fillStyle = `rgba(255,236,170,${a.toFixed(3)})`;
      ctx.fillRect(pt.x - 0.8, pt.y - 0.8, 1.6, 1.6);
    }
    if (!done) {
      const hp = helix(head);
      if ((hp.z > 0) === front) radial(hp.x, hp.y, 16, [255, 210, 120], 0.9);
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function spawnSpark(pt, k) {
    const a = Math.random() * TAU;
    const v = (10 + Math.random() * 40) * k;
    sparks.push({ x: pt.x, y: pt.y, z: pt.z, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 10, life: 0.5 + Math.random() * 0.8, r: 0.6 + Math.random() * 1.2 });
  }

  function updateSparks(t, dt) {
    const sp = prog(t, T.spiral[0], T.spiral[1]);
    if (sp > 0 && sp < 1) {
      const pt = helix(easeInOutSine(sp));
      for (let i = 0; i < 3; i++) spawnSpark(pt, 1);
    } else if (sp >= 1 && Math.random() < dt * 12) {
      spawnSpark(helix(Math.random()), 0.5);
    }
    for (const s of sparks) { s.life -= dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 20 * dt; }
    sparks = sparks.filter((s) => s.life > 0);
    if (sparks.length > 400) sparks.splice(0, sparks.length - 400);
  }

  function drawSparks() {
    ctx.globalCompositeOperation = 'lighter';
    for (const s of sparks) {
      const a = clamp(s.life / 0.8, 0, 1) * (s.z > 0 ? 1 : 0.4);
      ctx.fillStyle = `rgba(255,215,120,${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, TAU);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  // Контур сердца (нормирован: ширина ≈ 2)
  const HEART_PTS = [];
  for (let i = 0; i <= 120; i++) {
    const a = (i / 120) * TAU;
    HEART_PTS.push([
      (16 * Math.pow(Math.sin(a), 3)) / 16,
      (-(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) - 2.5) / 16,
    ]);
  }

  function drawHeart(x, y, size, alpha, glow) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size, size);
    ctx.beginPath();
    HEART_PTS.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
    ctx.closePath();
    const g = ctx.createRadialGradient(-0.35, -0.35, 0.05, -0.1, -0.1, 1.3);
    g.addColorStop(0, '#ffb8c4');
    g.addColorStop(0.35, '#ff3b5c');
    g.addColorStop(0.8, '#d1123a');
    g.addColorStop(1, '#8e0022');
    ctx.globalAlpha = alpha;
    ctx.shadowColor = 'rgba(255,30,70,0.9)';
    ctx.shadowBlur = (10 + 18 * glow) * dpr;
    ctx.fillStyle = g;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.ellipse(-0.42, -0.42, 0.22, 0.11, -0.6, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawStar(x, y, R, a, flash) {
    if (a <= 0.001 || R <= 0.1) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const gr = R * (3 + flash * 4);
    const g = ctx.createRadialGradient(x, y, 0, x, y, gr);
    g.addColorStop(0, `rgba(255,220,140,${0.6 * a})`);
    g.addColorStop(0.3, `rgba(255,170,60,${0.22 * a})`);
    g.addColorStop(1, 'rgba(255,140,40,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, gr, 0, TAU);
    ctx.fill();
    // Лучи вспышки
    if (flash > 0.01) {
      const len = R * 7 * flash;
      for (const [dx, dy] of [[1, 0], [0, 1]]) {
        const lg = ctx.createLinearGradient(x - dx * len, y - dy * len, x + dx * len, y + dy * len);
        lg.addColorStop(0, 'rgba(255,220,150,0)');
        lg.addColorStop(0.5, `rgba(255,240,200,${0.8 * flash * a})`);
        lg.addColorStop(1, 'rgba(255,220,150,0)');
        ctx.fillStyle = lg;
        if (dx) ctx.fillRect(x - len, y - 0.8, len * 2, 1.6);
        else ctx.fillRect(x - 0.8, y - len, 1.6, len * 2);
      }
    }
    // Четырёхлучевая звезда
    ctx.fillStyle = `rgba(255,248,225,${a})`;
    ctx.beginPath();
    for (let k = 0; k < 4; k++) {
      const ang = (k * Math.PI) / 2 - Math.PI / 2;
      const nx = ang + Math.PI / 2;
      const mid = ang + Math.PI / 4;
      if (k === 0) ctx.moveTo(x + Math.cos(ang) * R, y + Math.sin(ang) * R);
      ctx.quadraticCurveTo(x + Math.cos(mid) * R * 0.14, y + Math.sin(mid) * R * 0.14, x + Math.cos(nx) * R, y + Math.sin(nx) * R);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawTop(t) {
    const appear = prog(t, T.topHeart, T.topHeart + 0.9);
    if (appear <= 0) return;
    const x = L.cx;
    const y = L.treeTop - L.heartSize * 0.55;
    const glow = easeInOutCubic(prog(t, T.glow[0], T.glow[1]));

    let hsc = easeOutBack(appear);
    if (t >= T.heartBack) hsc = easeOutBack(prog(t, T.heartBack, T.heartBack + 0.7));
    else if (t >= T.shine) hsc *= 1 - easeInCubic(prog(t, T.shine, T.shine + 0.35));
    const pulse = 1 + 0.07 * Math.pow(Math.max(0, Math.sin(t * 3.2)), 8);
    if (hsc > 0.001) drawHeart(x, y, L.heartSize * 0.5 * hsc * pulse, Math.min(1, appear * 2), glow);

    if (t >= T.shine + 0.1 && t < T.heartBack + 0.7) {
      const grow = easeOutBack(prog(t, T.shine + 0.1, T.shine + 0.7));
      const fade = 1 - prog(t, T.heartBack, T.heartBack + 0.6);
      const flash = Math.exp(-Math.pow(t - (T.shine + 0.45), 2) / 0.06);
      drawStar(x, y, L.heartSize * 0.55 * grow * (1 + 0.08 * Math.sin(t * 7)), fade, flash);
    }
  }

  function render(t) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const o = easeInOutCubic(prog(t, T.outro, T.outro + T.outroDur));
    const s = lerp(1, L.outroScale, o);
    const shift = lerp(0, L.outroTargetY - L.outroPivotY, o);
    ctx.translate(L.cx, L.outroPivotY + shift);
    ctx.scale(s, s);
    ctx.translate(-L.cx, -L.outroPivotY);

    drawAmbient(t);
    drawSpiral(t, false);
    drawGlyphs(t);
    drawSpiral(t, true);
    drawSparks();
    drawTop(t);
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
    const dt = Math.min(0.05, ((now - prevNow) / 1000) * speed);
    prevNow = now;
    const t = ((now - t0) / 1000) * speed;
    updateDom(t);
    fireEvents(t);
    updateSparks(t, dt);
    render(t);
    requestAnimationFrame(frame);
  }

  function restart(at) {
    t0 = performance.now() - ((at || 0) * 1000) / speed;
    prevNow = performance.now();
    sparks = [];
    lastT = -1;
  }

  /* ---------- События ---------- */
  replayEl.addEventListener('click', () => restart(0));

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
    requestAnimationFrame(frame);
  }
  const fontsReady = document.fonts
    ? Promise.race([
        Promise.all([document.fonts.load(`600 12px "JetBrains Mono"`), document.fonts.load(`800 20px "Nunito"`)]),
        new Promise((r) => setTimeout(r, 1500)),
      ])
    : Promise.resolve();
  fontsReady.then(start, start);
})();
