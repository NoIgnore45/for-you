/**
 * Иллюстрированный 5★-баннер «Только для Лизы» (в духе Genshin Impact / Фонтейн):
 *  • Уникальные многослойные SVG-арты для каждой из 6 легендарок + главный арт баннера
 *  • Полноэкранная кинематографичная анимация пролёта золотого метеора + вспышка 5★
 *  • Интерактивная коллекция открытых 5★-карточек (нажатие открывает арт заново)
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LoveWishBanner = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  /* ---------- Уникальные иллюстрации для всех 6 легендарок 5★ ---------- */
  const ART_PALETTES = {
    liza_c6: ['#f6d38b', '#e66c8e', '#3a1428'],
    fontaine: ['#7fd4ff', '#f3d48c', '#0d2246'],
    resin: ['#90e8ff', '#e7cf8e', '#0e2438'],
    smile_r5: ['#ffe29e', '#f398b0', '#2b182c'],
    teyvat_star: ['#7ef0cf', '#ffe18f', '#0d2a2d'],
    garant: ['#f5a8c8', '#87d0ff', '#1d1638'],
  };

  const SLOT_LABELS = {
    liza_c6: 'Лиза · C6',
    fontaine: 'Фонтейн',
    resin: 'Смола',
    smile_r5: 'Улыбка R5',
    teyvat_star: 'Звезда',
    garant: 'Гарант',
  };

  let svgSeq = 0;

  function getItemArt(id) {
    const uid = String(id || 'garant');
    const p = `w${++svgSeq}`;
    if (uid === 'liza_c6') {
      return `
        <svg viewBox="0 0 200 200" class="wish-art-svg" aria-hidden="true">
          <defs>
            <radialGradient id="${p}-lc6" cx="50%" cy="46%" r="54%">
              <stop offset="0%" stop-color="#ffe8b8" stop-opacity="0.62"/>
              <stop offset="52%" stop-color="#d9587c" stop-opacity="0.28"/>
              <stop offset="100%" stop-color="#1a0b16" stop-opacity="0"/>
            </radialGradient>
            <linearGradient id="${p}-crown" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#fff4d2"/>
              <stop offset="55%" stop-color="#e5b869"/>
              <stop offset="100%" stop-color="#b97b32"/>
            </linearGradient>
            <radialGradient id="${p}-heart" cx="38%" cy="32%" r="68%">
              <stop offset="0%" stop-color="#ffd9e4"/>
              <stop offset="45%" stop-color="#eb5b80"/>
              <stop offset="100%" stop-color="#8b1436"/>
            </radialGradient>
          </defs>
          <circle cx="100" cy="100" r="92" fill="url(#${p}-lc6)"/>
          <circle cx="100" cy="100" r="74" fill="none" stroke="#f5d28b" stroke-opacity="0.35" stroke-dasharray="3 6"/>
          <circle cx="100" cy="100" r="58" fill="none" stroke="#f095ad" stroke-opacity="0.3"/>
          <!-- Созвездие C6 вокруг сердца -->
          <g fill="#fff0c6">
            <circle cx="100" cy="24" r="2.8"/><circle cx="164" cy="62" r="2.2"/><circle cx="164" cy="138" r="2.2"/>
            <circle cx="100" cy="176" r="2.8"/><circle cx="36" cy="138" r="2.2"/><circle cx="36" cy="62" r="2.2"/>
          </g>
          <!-- Корона сверху -->
          <path d="M62 78 L72 44 L88 64 L100 36 L112 64 L128 44 L138 78 Z" fill="url(#${p}-crown)" stroke="#fff6dc" stroke-width="1.2"/>
          <rect x="64" y="77" width="72" height="7" rx="3.5" fill="url(#${p}-crown)"/>
          <circle cx="100" cy="34" r="4" fill="#fff8e0"/>
          <!-- Хрустальное сердце -->
          <path d="M100 156 C100 156 58 131 58 106 C58 92 69 84 81 84 C90 84 96 89 100 96 C104 89 110 84 119 84 C131 84 142 92 142 106 C142 131 100 156 100 156 Z" fill="url(#${p}-heart)" stroke="#ffd2df" stroke-width="1.4"/>
          <path d="M76 96 Q84 91 90 100" fill="none" stroke="#fff" stroke-opacity="0.55" stroke-width="2.4" stroke-linecap="round"/>
          <!-- Четырёхлучевые звёзды -->
          <path d="M46 48 l2 6 6 2 -6 2 -2 6 -2-6 -6-2 6-2z" fill="#ffe8b0"/>
          <path d="M154 114 l1.6 4.8 4.8 1.6 -4.8 1.6 -1.6 4.8 -1.6-4.8 -4.8-1.6 4.8-1.6z" fill="#ffd2df"/>
        </svg>
      `;
    }
    if (uid === 'fontaine') {
      return `
        <svg viewBox="0 0 200 200" class="wish-art-svg" aria-hidden="true">
          <defs>
            <radialGradient id="${p}-fon" cx="50%" cy="45%" r="55%">
              <stop offset="0%" stop-color="#87dcff" stop-opacity="0.52"/>
              <stop offset="55%" stop-color="#2964a8" stop-opacity="0.28"/>
              <stop offset="100%" stop-color="#071226" stop-opacity="0"/>
            </radialGradient>
            <linearGradient id="${p}-spire" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#fff0c6"/>
              <stop offset="60%" stop-color="#88d2ff"/>
              <stop offset="100%" stop-color="#2b558e"/>
            </linearGradient>
          </defs>
          <circle cx="100" cy="100" r="92" fill="url(#${p}-fon)"/>
          <!-- Арка Кур-де-Фонтейна -->
          <path d="M44 156 V96 A56 56 0 0 1 156 96 V156" fill="none" stroke="#e9cb88" stroke-width="1.6" stroke-opacity="0.65"/>
          <path d="M56 156 V98 A44 44 0 0 1 144 98 V156" fill="none" stroke="#85d7ff" stroke-width="1" stroke-opacity="0.45"/>
          <!-- Месяц -->
          <path d="M132 48 A20 20 0 1 0 148 76 A15 15 0 1 1 132 48 Z" fill="#fff1c4"/>
          <!-- Башня / шпиль с огнями -->
          <path d="M100 44 L106 94 L120 146 H80 L94 94 Z" fill="url(#${p}-spire)" opacity="0.92"/>
          <path d="M88 118 H112 M92 98 H108" stroke="#fff6db" stroke-width="1.4"/>
          <path d="M90 146 Q100 130 110 146" fill="#0d1b36"/>
          <!-- Водная гладь Фонтейна -->
          <ellipse cx="100" cy="158" rx="64" ry="12" fill="none" stroke="#86dcff" stroke-opacity="0.55" stroke-width="1.4"/>
          <ellipse cx="100" cy="158" rx="40" ry="6.5" fill="none" stroke="#ffe4a4" stroke-opacity="0.5" stroke-width="1"/>
          <path d="M58 64 l2 5 5 2 -5 2 -2 5 -2-5 -5-2 5-2z" fill="#fff2c8"/>
          <circle cx="72" cy="88" r="2" fill="#9ee5ff"/><circle cx="132" cy="112" r="2.2" fill="#ffe6a8"/>
        </svg>
      `;
    }
    if (uid === 'resin') {
      return `
        <svg viewBox="0 0 200 200" class="wish-art-svg" aria-hidden="true">
          <defs>
            <radialGradient id="${p}-res" cx="50%" cy="50%" r="54%">
              <stop offset="0%" stop-color="#9cf2ff" stop-opacity="0.6"/>
              <stop offset="50%" stop-color="#3a89c9" stop-opacity="0.28"/>
              <stop offset="100%" stop-color="#081424" stop-opacity="0"/>
            </radialGradient>
            <linearGradient id="${p}-moon" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#ffffff"/>
              <stop offset="42%" stop-color="#9ceeff"/>
              <stop offset="100%" stop-color="#3c91df"/>
            </linearGradient>
          </defs>
          <circle cx="100" cy="100" r="90" fill="url(#${p}-res)"/>
          <circle cx="100" cy="100" r="70" fill="none" stroke="#e9ce8e" stroke-opacity="0.45" stroke-width="1.2"/>
          <circle cx="100" cy="100" r="62" fill="none" stroke="#9beeff" stroke-opacity="0.35" stroke-dasharray="4 5"/>
          <!-- Первородная смола (легендарный сияющий полумесяц) -->
          <path d="M116 44 A52 52 0 1 0 150 134 A40 40 0 1 1 116 44 Z" fill="url(#${p}-moon)" stroke="#ffffff" stroke-width="1.2"/>
          <path d="M126 78 l4 12 12 4 -12 4 -4 12 -4-12 -12-4 12-4z" fill="#fff4cf"/>
          <path d="M144 58 l1.8 5 5 1.8 -5 1.8 -1.8 5 -1.8-5 -5-1.8 5-1.8z" fill="#a8f4ff"/>
          <circle cx="62" cy="148" r="2.6" fill="#ffe6a4"/><circle cx="148" cy="146" r="2" fill="#9cf2ff"/>
        </svg>
      `;
    }
    if (uid === 'smile_r5') {
      return `
        <svg viewBox="0 0 200 200" class="wish-art-svg" aria-hidden="true">
          <defs>
            <radialGradient id="${p}-sw" cx="50%" cy="50%" r="54%">
              <stop offset="0%" stop-color="#ffe7aa" stop-opacity="0.62"/>
              <stop offset="52%" stop-color="#e3799b" stop-opacity="0.26"/>
              <stop offset="100%" stop-color="#190e1c" stop-opacity="0"/>
            </radialGradient>
            <linearGradient id="${p}-blade" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#fffdf4"/>
              <stop offset="50%" stop-color="#f3cd82"/>
              <stop offset="100%" stop-color="#e07e9a"/>
            </linearGradient>
          </defs>
          <circle cx="100" cy="100" r="90" fill="url(#${p}-sw)"/>
          <circle cx="100" cy="100" r="68" fill="none" stroke="#f7d58e" stroke-opacity="0.35" stroke-dasharray="2 6"/>
          <!-- Диагональный 5★ сияющий клинок -->
          <g transform="rotate(42 100 100)">
            <path d="M100 24 L110 116 L100 128 L90 116 Z" fill="url(#${p}-blade)" stroke="#fff8e0" stroke-width="1.2"/>
            <line x1="100" y1="34" x2="100" y2="118" stroke="#ffffff" stroke-opacity="0.7" stroke-width="1.4"/>
            <path d="M74 122 Q100 112 126 122 Q100 132 74 122 Z" fill="#f5ce80" stroke="#fff4d0" stroke-width="1"/>
            <rect x="96" y="128" width="8" height="32" rx="4" fill="#c76883"/>
            <circle cx="100" cy="166" r="6" fill="#ffe6a8"/>
            <circle cx="100" cy="122" r="5" fill="#fff4d8"/>
          </g>
          <path d="M52 58 l3 9 9 3 -9 3 -3 9 -3-9 -9-3 9-3z" fill="#fff1c4"/>
          <path d="M148 134 l2.4 7 7 2.4 -7 2.4 -2.4 7 -2.4-7 -7-2.4 7-2.4z" fill="#ffd0de"/>
        </svg>
      `;
    }
    if (uid === 'teyvat_star') {
      return `
        <svg viewBox="0 0 200 200" class="wish-art-svg" aria-hidden="true">
          <defs>
            <radialGradient id="${p}-ts" cx="56%" cy="44%" r="56%">
              <stop offset="0%" stop-color="#fff0b8" stop-opacity="0.65"/>
              <stop offset="48%" stop-color="#4dd0b8" stop-opacity="0.28"/>
              <stop offset="100%" stop-color="#071a1e" stop-opacity="0"/>
            </radialGradient>
            <linearGradient id="${p}-tail" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stop-color="#57d8bf" stop-opacity="0"/>
              <stop offset="55%" stop-color="#9cf0da" stop-opacity="0.55"/>
              <stop offset="100%" stop-color="#fff5ce" stop-opacity="0.98"/>
            </linearGradient>
          </defs>
          <circle cx="100" cy="100" r="92" fill="url(#${p}-ts)"/>
          <!-- Линии созвездия -->
          <path d="M40 132 L76 112 L106 136 L146 98" fill="none" stroke="#85e9d4" stroke-opacity="0.45" stroke-width="1.2"/>
          <g fill="#a9f7e4"><circle cx="40" cy="132" r="2.8"/><circle cx="76" cy="112" r="2.4"/><circle cx="106" cy="136" r="2.4"/><circle cx="146" cy="98" r="2.8"/></g>
          <!-- Падающий золотой метеор -->
          <path d="M36 142 Q88 104 134 62" fill="none" stroke="url(#${p}-tail)" stroke-width="10" stroke-linecap="round"/>
          <path d="M42 138 Q90 102 134 62" fill="none" stroke="#fff9df" stroke-width="3" stroke-linecap="round"/>
          <path d="M134 36 l6 20 20 6 -20 6 -6 20 -6-20 -20-6 20-6z" fill="#fff7da"/>
          <circle cx="134" cy="62" r="7" fill="#ffffff"/>
        </svg>
      `;
    }
    // garant (Переплетающиеся судьбы)
    return `
      <svg viewBox="0 0 200 200" class="wish-art-svg" aria-hidden="true">
        <defs>
          <radialGradient id="${p}-fate-bg" cx="50%" cy="50%" r="54%">
            <stop offset="0%" stop-color="#f7b2d4" stop-opacity="0.56"/>
            <stop offset="50%" stop-color="#69b8f5" stop-opacity="0.32"/>
            <stop offset="100%" stop-color="#120d26" stop-opacity="0"/>
          </radialGradient>
          <linearGradient id="${p}-fate-orb" x1="15%" y1="15%" x2="85%" y2="85%">
            <stop offset="0%" stop-color="#fff4fa"/>
            <stop offset="45%" stop-color="#f49bc4"/>
            <stop offset="100%" stop-color="#6ebef7"/>
          </linearGradient>
        </defs>
        <circle cx="100" cy="100" r="92" fill="url(#${p}-fate-bg)"/>
        <!-- Внешние кольца Переплетающихся Судеб -->
        <ellipse cx="100" cy="100" rx="68" ry="30" transform="rotate(-32 100 100)" fill="none" stroke="#f5d58e" stroke-width="1.6" stroke-opacity="0.72"/>
        <ellipse cx="100" cy="100" rx="68" ry="30" transform="rotate(32 100 100)" fill="none" stroke="#9cd8ff" stroke-width="1.5" stroke-opacity="0.65"/>
        <!-- Сфера Судьбы -->
        <circle cx="100" cy="100" r="36" fill="url(#${p}-fate-orb)" stroke="#fff3cf" stroke-width="1.8"/>
        <path d="M100 72 l5 23 23 5 -23 5 -5 23 -5-23 -23-5 23-5z" fill="#ffffff" fill-opacity="0.92"/>
        <path d="M52 54 l2.4 7 7 2.4 -7 2.4 -2.4 7 -2.4-7 -7-2.4 7-2.4z" fill="#ffe9b0"/>
        <path d="M150 134 l2 6 6 2 -6 2 -2 6 -2-6 -6-2 6-2z" fill="#ffd0e4"/>
      </svg>
    `;
  }

  /** Главная иллюстрированная и анимированная сцена баннера (Фонтейн × Париж × 5★ созвездие Лизы) */
  function getBannerHeroArt() {
    const p = `bh${++svgSeq}`;
    return `
      <svg viewBox="0 0 340 192" class="wb-hero-svg" aria-hidden="true">
        <defs>
          <radialGradient id="${p}-sky" cx="50%" cy="44%" r="64%">
            <stop offset="0%" stop-color="#f7d48c" stop-opacity="0.28"/>
            <stop offset="44%" stop-color="#d46892" stop-opacity="0.18"/>
            <stop offset="76%" stop-color="#4388d6" stop-opacity="0.14"/>
            <stop offset="100%" stop-color="#090d1f" stop-opacity="0"/>
          </radialGradient>
          <linearGradient id="${p}-arch" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#ffe7aa" stop-opacity="0.72"/>
            <stop offset="55%" stop-color="#9ad8ff" stop-opacity="0.35"/>
            <stop offset="100%" stop-color="#d87a9e" stop-opacity="0.1"/>
          </linearGradient>
          <linearGradient id="${p}-comet1" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#ffd57a" stop-opacity="0"/>
            <stop offset="100%" stop-color="#fff7dc" stop-opacity="0.95"/>
          </linearGradient>
          <linearGradient id="${p}-comet2" x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#8bd6ff" stop-opacity="0"/>
            <stop offset="100%" stop-color="#e3f5ff" stop-opacity="0.88"/>
          </linearGradient>
          <linearGradient id="${p}-crown" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#fff8df"/>
            <stop offset="55%" stop-color="#efc473"/>
            <stop offset="100%" stop-color="#c48335"/>
          </linearGradient>
          <radialGradient id="${p}-gem" cx="38%" cy="32%" r="68%">
            <stop offset="0%" stop-color="#ffe4ec"/>
            <stop offset="48%" stop-color="#e86289"/>
            <stop offset="100%" stop-color="#7c183c"/>
          </radialGradient>
          <linearGradient id="${p}-fate" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#fff4fa"/>
            <stop offset="50%" stop-color="#f29cc4"/>
            <stop offset="100%" stop-color="#78c4fa"/>
          </linearGradient>
        </defs>

        <!-- Мягкое сияние туманности -->
        <rect width="340" height="192" fill="url(#${p}-sky)"/>

        <!-- Силуэты небесных арок Фонтейна и шпиля на горизонте -->
        <path d="M24 184 Q88 158 170 166 Q252 158 316 184" fill="none" stroke="#8ad4ff" stroke-opacity="0.24" stroke-width="1.2"/>
        <path d="M56 176 V92 A114 96 0 0 1 284 92 V176" fill="none" stroke="url(#${p}-arch)" stroke-width="1.3"/>
        <path d="M76 174 V96 A94 78 0 0 1 264 96 V174" fill="none" stroke="#f5d58e" stroke-opacity="0.22" stroke-dasharray="3 6"/>

        <!-- Небесный полумесяц и шпиль слева -->
        <path d="M62 42 A18 18 0 1 0 77 67 A13.5 13.5 0 1 1 62 42 Z" fill="#ffefc2" opacity="0.88"/>
        <path d="M282 168 L286 116 L290 168 M279 144 H293 M281 156 H291" stroke="#ffe5aa" stroke-opacity="0.32" stroke-width="1.1" fill="none"/>

        <!-- Вращающиеся астролябии за центральным кристаллом -->
        <g class="wb-orbit-slow" style="transform-origin:170px 92px">
          <circle cx="170" cy="92" r="68" fill="none" stroke="#f3d289" stroke-opacity="0.34" stroke-dasharray="2.5 7"/>
          <circle cx="170" cy="92" r="54" fill="none" stroke="#88d4ff" stroke-opacity="0.28"/>
          <circle cx="170" cy="24" r="3" fill="#ffe9ad"/>
          <circle cx="238" cy="92" r="2.4" fill="#9ce0ff"/>
          <circle cx="170" cy="160" r="2.6" fill="#f7b3cc"/>
          <circle cx="102" cy="92" r="2.4" fill="#ffe9ad"/>
        </g>
        <g class="wb-orbit-rev" style="transform-origin:170px 92px">
          <ellipse cx="170" cy="92" rx="84" ry="28" transform="rotate(-18 170 92)" fill="none" stroke="#f2b2cc" stroke-opacity="0.32" stroke-width="1.1"/>
          <ellipse cx="170" cy="92" rx="84" ry="28" transform="rotate(18 170 92)" fill="none" stroke="#8cd6ff" stroke-opacity="0.28" stroke-width="1.1"/>
        </g>

        <!-- Две падающие кометы (золотая и гидро-лазурная) -->
        <line x1="22" y1="22" x2="108" y2="66" stroke="url(#${p}-comet1)" stroke-width="2.2" stroke-linecap="round"/>
        <circle cx="108" cy="66" r="2.5" fill="#fff7da"/>
        <line x1="318" y1="26" x2="236" y2="64" stroke="url(#${p}-comet2)" stroke-width="1.8" stroke-linecap="round"/>
        <circle cx="236" cy="64" r="2.2" fill="#dff4ff"/>

        <!-- Две парящие Сферы Судеб слева и справа (Кирилл и Лиза) -->
        <g class="wb-drift">
          <circle cx="88" cy="108" r="13" fill="url(#${p}-fate)" fill-opacity="0.88" stroke="#fff3d2" stroke-width="1.1"/>
          <path d="M88 99 l2 7 7 2 -7 2 -2 7 -2-7 -7-2 7-2z" fill="#ffffff"/>
        </g>
        <g class="wb-drift-alt">
          <circle cx="252" cy="104" r="11.5" fill="url(#${p}-crown)" fill-opacity="0.86" stroke="#fff7df" stroke-width="1.1"/>
          <path d="M252 96 l1.8 6.2 6.2 1.8 -6.2 1.8 -1.8 6.2 -1.8-6.2 -6.2-1.8 6.2-1.8z" fill="#ffffff"/>
        </g>

        <!-- Центральная эмблема 5★: Корона + сияющее хрустальное сердце + 4-лучевая звезда -->
        <g class="wb-pulse" style="transform-origin:170px 92px">
          <path d="M170 28 L178 78 L228 92 L178 106 L170 156 L162 106 L112 92 L162 78 Z" fill="#fff2cc" fill-opacity="0.28"/>
          <!-- Корона -->
          <path d="M148 72 L154 50 L163 63 L170 45 L177 63 L186 50 L192 72 Z" fill="url(#${p}-crown)" stroke="#fff8e0" stroke-width="1"/>
          <rect x="149" y="71" width="42" height="4.5" rx="2.2" fill="url(#${p}-crown)"/>
          <circle cx="170" cy="43" r="2.6" fill="#ffffff"/>
          <!-- Хрустальное сердце -->
          <path d="M170 130 C170 130 142 113 142 96 C142 86 150 80 158 80 C164 80 168 84 170 89 C172 84 176 80 182 80 C190 80 198 86 198 96 C198 113 170 130 170 130 Z" fill="url(#${p}-gem)" stroke="#ffd6e3" stroke-width="1.3"/>
          <path d="M153 89 Q159 85 163 92" fill="none" stroke="#ffffff" stroke-opacity="0.65" stroke-width="2" stroke-linecap="round"/>
          <!-- Искорка в центре -->
          <path d="M170 94 l2.2 6.8 6.8 2.2 -6.8 2.2 -2.2 6.8 -2.2-6.8 -6.8-2.2 6.8-2.2z" fill="#fff7e2" fill-opacity="0.92"/>
        </g>

        <!-- Мерцающие 4-лучевые звёздочки и пыль -->
        <g class="wb-twinkle" fill="#ffe9b2">
          <path d="M44 128 l2 6 6 2 -6 2 -2 6 -2-6 -6-2 6-2z"/>
          <path d="M294 64 l2.2 6.6 6.6 2.2 -6.6 2.2 -2.2 6.6 -2.2-6.6 -6.6-2.2 6.6-2.2z"/>
          <path d="M126 38 l1.4 4.2 4.2 1.4 -4.2 1.4 -1.4 4.2 -1.4-4.2 -4.2-1.4 4.2-1.4z" fill="#ffd2e2"/>
          <path d="M218 142 l1.6 4.8 4.8 1.6 -4.8 1.6 -1.6 4.8 -1.6-4.8 -4.8-1.6 4.8-1.6z" fill="#9fe0ff"/>
        </g>
        <g fill="#fff0cc" opacity="0.72">
          <circle cx="38" cy="84" r="1.4"/><circle cx="304" cy="118" r="1.6"/>
          <circle cx="116" cy="154" r="1.4"/><circle cx="228" cy="36" r="1.5"/>
          <circle cx="144" cy="166" r="1.2"/><circle cx="198" cy="164" r="1.2"/>
        </g>
      </svg>
    `;
  }

  /** Рендер полной визуальной карточки «Баннер: Только для Лизы» (для вкладки Геншин) */
  function renderBannerCard(items, pulledIds, selectedItem) {
    const list = items || [];
    const pulled = Array.isArray(pulledIds) ? pulledIds : [];
    const cur = selectedItem || null;

    return `
      <div class="wish-banner-card">
        <div class="wb-top-bar">
          <span class="wb-pill">✦ МОЛИТВА СОБЫТИЯ · 5★</span>
          <span class="wb-primos">✦ ∞ · ${pulled.length}/${list.length}</span>
        </div>

        <div class="wb-stage">
          ${cur ? `
            <div class="wb-reveal-inline">
              <div class="wb-rays" aria-hidden="true"></div>
              <div class="wb-art-frame">${getItemArt(cur.id)}</div>
              <div class="wb-stars">★ ★ ★ ★ ★</div>
              <div class="wb-elem">${esc(cur.element)}</div>
              <div class="wb-name">${esc(cur.name)}</div>
              <p class="wb-lore">${esc(cur.lore)}</p>
            </div>
          ` : `
            <div class="wb-hero-stage">
              ${getBannerHeroArt()}
              <div class="wb-hero-caption">
                <div class="wb-hero-title">Только для Лизы</div>
                <div class="wb-hero-sub">гарант 100% на 5★ · без проигрыша 50/50</div>
              </div>
            </div>
          `}
        </div>

        <!-- Коллекция всех 6 легендарок (можно нажать на открытую, чтобы полюбоваться артом) -->
        <div class="wb-collection">
          ${list.map((it) => {
            const owned = pulled.includes(it.id);
            const active = cur && cur.id === it.id;
            return `
              <button type="button" class="wb-slot${owned ? ' owned' : ''}${active ? ' active' : ''}"
                data-hub="${owned ? 'genshin-inspect' : ''}" data-id="${esc(it.id)}"
                ${owned ? '' : 'disabled'} title="${owned ? esc(it.name) : 'Ещё не открыто'}">
                <div class="wb-slot-art">${owned ? getItemArt(it.id) : '<span class="wb-lock">✦</span>'}</div>
                <span class="wb-slot-lbl">${owned ? esc(SLOT_LABELS[it.id] || it.name.split('·')[0].trim().slice(0, 12)) : '???'}</span>
              </button>
            `;
          }).join('')}
        </div>

        <button type="button" class="wb-pull-btn" data-hub="genshin-pull">
          <span class="wb-pull-shine" aria-hidden="true"></span>
          <span class="wb-pull-txt">✦ Помолиться · 160 примогемов</span>
        </button>
      </div>
    `;
  }

  /**
   * Полноэкранная кинематографичная анимация 5★-молитвы (пролёт золотого метеора -> вспышка -> арт 5★).
   */
  function playWishOverlay(item, opts) {
    const el = document.getElementById('wish-overlay');
    if (!el || !item) return;
    const options = opts || {};
    const pal = ART_PALETTES[item.id] || ART_PALETTES.garant;

    let revealed = false;
    let timer = 0;

    function showReveal() {
      if (revealed) return;
      revealed = true;
      clearTimeout(timer);
      el.classList.remove('phase-meteor');
      el.classList.add('phase-reveal');
      if (options.onHaptic) options.onHaptic('success');
      if (options.onBurst) options.onBurst();
    }

    function close() {
      clearTimeout(timer);
      el.classList.remove('open', 'phase-meteor', 'phase-reveal');
      el.setAttribute('aria-hidden', 'true');
      setTimeout(() => { el.innerHTML = ''; }, 320);
    }

    el.style.setProperty('--w-c1', pal[0]);
    el.style.setProperty('--w-c2', pal[1]);
    el.style.setProperty('--w-bg', pal[2]);

    el.innerHTML = `
      <div class="wo-sky">
        <div class="wo-stars"></div>
        <!-- Фаза 1: пролёт золотого 5★ метеора -->
        <div class="wo-meteor-stage">
          <div class="wo-comet">
            <div class="wo-comet-tail"></div>
            <div class="wo-comet-head"></div>
          </div>
          <div class="wo-impact"></div>
          <button type="button" class="wo-skip" data-wo="skip">Пропустить ›</button>
        </div>

        <!-- Фаза 2: раскрытие 5★ арта -->
        <div class="wo-reveal-stage">
          <div class="wo-sunburst"></div>
          <div class="wo-badge">${esc(item.element || '5★ ЛЕГЕНДАРКА')}</div>
          <div class="wo-art">${getItemArt(item.id)}</div>
          <div class="wo-stars-row">
            <i style="--s:0">★</i><i style="--s:1">★</i><i style="--s:2">★</i><i style="--s:3">★</i><i style="--s:4">★</i>
          </div>
          <h2 class="wo-name">${esc(item.name)}</h2>
          <p class="wo-lore">${esc(item.lore)}</p>
          <div class="wo-btns">
            <button type="button" class="wo-btn-ghost" data-wo="again">✦ Ещё раз</button>
            <button type="button" class="wo-btn-main" data-wo="close">Принять 5★</button>
          </div>
        </div>
      </div>
    `;

    el.classList.remove('phase-reveal');
    el.classList.add('open', 'phase-meteor');
    el.setAttribute('aria-hidden', 'false');

    if (options.onHaptic) {
      options.onHaptic('light');
      setTimeout(() => { if (!revealed && options.onHaptic) options.onHaptic('medium'); }, 650);
    }

    timer = setTimeout(showReveal, 1320);

    el.onclick = (e) => {
      const btn = e.target.closest('[data-wo]');
      if (!btn) {
        if (!revealed) showReveal();
        return;
      }
      const act = btn.dataset.wo;
      if (act === 'skip') showReveal();
      else if (act === 'close') close();
      else if (act === 'again') {
        close();
        if (options.onAgain) setTimeout(() => options.onAgain(), 120);
      }
    };
  }

  return { getItemArt, getBannerHeroArt, renderBannerCard, playWishOverlay, ART_PALETTES };
});
