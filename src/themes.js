/**
 * 8 живых тем оформления для мини-аппа «Кирилл & Лиза».
 * Меняются мгновенно в реальном времени (CSS-переменные + звёздное небо Canvas + шапка Telegram).
 * Экспортируется для Node-тестов (tests/hub.test.js).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LoveThemes = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const STORAGE_KEY = 'liza_theme_v1';

  const THEMES = [
    {
      id: 'obsidian',
      name: 'Обсидиан',
      desc: 'Тёплое шампанское и роза',
      isLight: false,
      swatches: ['#09090d', '#d6b889', '#c96e7f'],
      vars: {
        '--bg': '#09090d',
        '--surface': '#111117',
        '--surface-2': '#171720',
        '--card-bg': 'rgba(17, 17, 23, 0.88)',
        '--card-paper-bg': 'linear-gradient(160deg, rgba(25, 22, 26, 0.9), rgba(16, 16, 22, 0.92))',
        '--nav-bg': 'rgba(15, 15, 21, 0.92)',
        '--field-bg': 'rgba(255, 255, 255, 0.035)',
        '--pill-bg': 'rgba(255, 255, 255, 0.025)',
        '--line': 'rgba(255, 255, 255, 0.075)',
        '--line-accent': 'rgba(214, 184, 137, 0.28)',
        '--ink': '#f3efe8',
        '--ink-2': '#a09b93',
        '--ink-3': '#66625c',
        '--champagne': '#d6b889',
        '--rose': '#c96e7f',
      },
      canvas: { bg: '#09090d', starA: '255,222,175', starB: '180,235,255', glowA: 'rose', glowB: 'gold', alpha: 0.06 },
    },
    {
      id: 'paris',
      name: 'Вечерний Париж',
      desc: 'Винный бархат и тёплое золото',
      isLight: false,
      swatches: ['#13090e', '#e4be84', '#e37790'],
      vars: {
        '--bg': '#13090e',
        '--surface': '#1c0f16',
        '--surface-2': '#26141d',
        '--card-bg': 'rgba(27, 14, 21, 0.88)',
        '--card-paper-bg': 'linear-gradient(160deg, rgba(42, 20, 30, 0.92), rgba(24, 12, 19, 0.94))',
        '--nav-bg': 'rgba(24, 12, 18, 0.94)',
        '--field-bg': 'rgba(255, 232, 238, 0.045)',
        '--pill-bg': 'rgba(255, 224, 232, 0.03)',
        '--line': 'rgba(255, 220, 230, 0.09)',
        '--line-accent': 'rgba(228, 190, 132, 0.34)',
        '--ink': '#f7eef0',
        '--ink-2': '#b79ca3',
        '--ink-3': '#7c6169',
        '--champagne': '#e4be84',
        '--rose': '#e37790',
      },
      canvas: { bg: '#13090e', starA: '255,216,165', starB: '255,180,205', glowA: 'rose', glowB: 'gold', alpha: 0.085 },
    },
    {
      id: 'fontaine',
      name: 'Фонтейн',
      desc: 'Сапфировая полночь и лазурь',
      isLight: false,
      swatches: ['#070d1b', '#7bc5f5', '#e5c98c'],
      vars: {
        '--bg': '#070d1b',
        '--surface': '#0e172c',
        '--surface-2': '#14203b',
        '--card-bg': 'rgba(13, 22, 42, 0.88)',
        '--card-paper-bg': 'linear-gradient(160deg, rgba(18, 32, 58, 0.92), rgba(11, 19, 36, 0.94))',
        '--nav-bg': 'rgba(11, 18, 34, 0.94)',
        '--field-bg': 'rgba(180, 220, 255, 0.05)',
        '--pill-bg': 'rgba(160, 210, 255, 0.035)',
        '--line': 'rgba(160, 210, 255, 0.1)',
        '--line-accent': 'rgba(123, 197, 245, 0.34)',
        '--ink': '#edf4fc',
        '--ink-2': '#98adc8',
        '--ink-3': '#5b708f',
        '--champagne': '#e5c98c',
        '--rose': '#7bc5f5',
      },
      canvas: { bg: '#070d1b', starA: '245,224,170', starB: '130,210,255', glowA: 'mint', glowB: 'gold', alpha: 0.08 },
    },
    {
      id: 'emerald',
      name: 'Зимний сад',
      desc: 'Хвойный изумруд и нефрит',
      isLight: false,
      swatches: ['#07110e', '#7ec9a8', '#dfc08a'],
      vars: {
        '--bg': '#07110e',
        '--surface': '#0d1b17',
        '--surface-2': '#132620',
        '--card-bg': 'rgba(13, 26, 22, 0.88)',
        '--card-paper-bg': 'linear-gradient(160deg, rgba(19, 38, 31, 0.92), rgba(11, 22, 18, 0.94))',
        '--nav-bg': 'rgba(10, 21, 17, 0.94)',
        '--field-bg': 'rgba(195, 255, 232, 0.045)',
        '--pill-bg': 'rgba(180, 245, 220, 0.03)',
        '--line': 'rgba(185, 245, 222, 0.09)',
        '--line-accent': 'rgba(126, 201, 168, 0.34)',
        '--ink': '#edf6f2',
        '--ink-2': '#93b3a6',
        '--ink-3': '#577368',
        '--champagne': '#dfc08a',
        '--rose': '#7ec9a8',
      },
      canvas: { bg: '#07110e', starA: '240,220,170', starB: '130,245,205', glowA: 'mint', glowB: 'gold', alpha: 0.08 },
    },
    {
      id: 'sakura',
      name: 'Сумеречная сакура',
      desc: 'Сливовая ночь и лепестки',
      isLight: false,
      swatches: ['#110b16', '#eba6bc', '#bca8eb'],
      vars: {
        '--bg': '#110b16',
        '--surface': '#1b1224',
        '--surface-2': '#241830',
        '--card-bg': 'rgba(26, 17, 35, 0.88)',
        '--card-paper-bg': 'linear-gradient(160deg, rgba(40, 24, 48, 0.92), rgba(22, 14, 30, 0.94))',
        '--nav-bg': 'rgba(22, 14, 30, 0.94)',
        '--field-bg': 'rgba(245, 215, 255, 0.05)',
        '--pill-bg': 'rgba(240, 205, 255, 0.035)',
        '--line': 'rgba(235, 200, 255, 0.095)',
        '--line-accent': 'rgba(235, 166, 188, 0.36)',
        '--ink': '#f6eef8',
        '--ink-2': '#b39ebc',
        '--ink-3': '#766180',
        '--champagne': '#eba6bc',
        '--rose': '#bca8eb',
      },
      canvas: { bg: '#110b16', starA: '255,200,220', starB: '205,190,255', glowA: 'rose', glowB: 'rose', alpha: 0.075 },
    },
    {
      id: 'midnight',
      name: 'Монохром',
      desc: 'Чистый графит и серебро',
      isLight: false,
      swatches: ['#060608', '#d6dce6', '#9ca5b6'],
      vars: {
        '--bg': '#060608',
        '--surface': '#101115',
        '--surface-2': '#181a20',
        '--card-bg': 'rgba(15, 16, 20, 0.9)',
        '--card-paper-bg': 'linear-gradient(160deg, rgba(24, 26, 32, 0.92), rgba(14, 15, 19, 0.94))',
        '--nav-bg': 'rgba(13, 14, 18, 0.94)',
        '--field-bg': 'rgba(255, 255, 255, 0.04)',
        '--pill-bg': 'rgba(255, 255, 255, 0.03)',
        '--line': 'rgba(255, 255, 255, 0.09)',
        '--line-accent': 'rgba(214, 220, 230, 0.32)',
        '--ink': '#f4f6fa',
        '--ink-2': '#9ea5b3',
        '--ink-3': '#616773',
        '--champagne': '#d6dce6',
        '--rose': '#9ca5b6',
      },
      canvas: { bg: '#060608', starA: '230,235,245', starB: '175,190,215', glowA: 'mint', glowB: 'gold', alpha: 0.03 },
    },
    {
      id: 'latte',
      name: 'Кофе и пергамент',
      desc: 'Тёплая светлая тема',
      isLight: true,
      swatches: ['#f4eee6', '#9c6836', '#b55666'],
      vars: {
        '--bg': '#f4eee6',
        '--surface': '#fbf7f1',
        '--surface-2': '#ede4d8',
        '--card-bg': 'rgba(252, 248, 242, 0.9)',
        '--card-paper-bg': 'linear-gradient(160deg, rgba(255, 250, 243, 0.96), rgba(243, 234, 222, 0.94))',
        '--nav-bg': 'rgba(252, 247, 240, 0.94)',
        '--field-bg': 'rgba(42, 30, 20, 0.045)',
        '--pill-bg': 'rgba(42, 30, 20, 0.035)',
        '--line': 'rgba(56, 38, 24, 0.11)',
        '--line-accent': 'rgba(156, 104, 54, 0.36)',
        '--ink': '#231b16',
        '--ink-2': '#6d5d51',
        '--ink-3': '#9b8b7e',
        '--champagne': '#9c6836',
        '--rose': '#b55666',
      },
      canvas: { bg: '#f4eee6', starA: '176,126,78', starB: '188,104,118', glowA: 'gold', glowB: 'rose', alpha: 0.04 },
    },
    {
      id: 'porcelain',
      name: 'Фарфор и роза',
      desc: 'Светлая воздушная палитра',
      isLight: true,
      swatches: ['#f6f2f5', '#b84f68', '#96724c'],
      vars: {
        '--bg': '#f6f2f5',
        '--surface': '#fcf9fb',
        '--surface-2': '#ece4ea',
        '--card-bg': 'rgba(253, 250, 252, 0.9)',
        '--card-paper-bg': 'linear-gradient(160deg, rgba(255, 249, 252, 0.96), rgba(244, 234, 240, 0.94))',
        '--nav-bg': 'rgba(252, 248, 251, 0.94)',
        '--field-bg': 'rgba(45, 26, 38, 0.045)',
        '--pill-bg': 'rgba(45, 26, 38, 0.035)',
        '--line': 'rgba(60, 34, 50, 0.11)',
        '--line-accent': 'rgba(184, 79, 104, 0.34)',
        '--ink': '#211922',
        '--ink-2': '#6c5a68',
        '--ink-3': '#9c8a98',
        '--champagne': '#96724c',
        '--rose': '#b84f68',
      },
      canvas: { bg: '#f6f2f5', starA: '184,96,122', starB: '160,126,88', glowA: 'rose', glowB: 'gold', alpha: 0.04 },
    },
  ];

  let activeTheme = THEMES[0];

  function getById(id) {
    return THEMES.find((t) => t.id === id) || THEMES[0];
  }

  function loadSavedId() {
    try {
      return (typeof localStorage !== 'undefined' && localStorage.getItem(STORAGE_KEY)) || 'obsidian';
    } catch (e) {
      return 'obsidian';
    }
  }

  function applyTheme(id, save) {
    const theme = getById(id);
    activeTheme = theme;
    if (typeof document !== 'undefined' && document.documentElement) {
      const rootEl = document.documentElement;
      rootEl.setAttribute('data-theme', theme.id);
      rootEl.setAttribute('data-theme-mode', theme.isLight ? 'light' : 'dark');
      for (const [k, v] of Object.entries(theme.vars)) {
        rootEl.style.setProperty(k, v);
      }
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', theme.vars['--bg']);
    }
    if (typeof window !== 'undefined' && window.Telegram && window.Telegram.WebApp) {
      try {
        const tg = window.Telegram.WebApp;
        tg.setHeaderColor && tg.setHeaderColor(theme.vars['--bg']);
        tg.setBackgroundColor && tg.setBackgroundColor(theme.vars['--bg']);
      } catch (e) { /* noop */ }
    }
    if (save !== false) {
      try {
        if (typeof localStorage !== 'undefined') localStorage.setItem(STORAGE_KEY, theme.id);
      } catch (e) { /* noop */ }
    }
    return theme;
  }

  function init() {
    let initId = loadSavedId();
    if (typeof location !== 'undefined') {
      const q = new URLSearchParams(location.search).get('theme');
      if (q && THEMES.some((t) => t.id === q)) initId = q;
    }
    return applyTheme(initId, false);
  }

  return {
    THEMES,
    getById,
    getActive: () => activeTheme,
    applyTheme,
    init,
  };
});
