/**
 * Закрытое пространство для двоих — Кирилл и Лиза.
 * Чистый редакционный минимализм + живые двусторонние взаимодействия:
 *   • Двое (живые аватарки и статусы обоих)
 *   • Вопрос дня (слепое раскрытие — ответы видны, когда ответили оба)
 *   • Прикосновения (Обнять · Поцеловать · Думаю о тебе · Скучаю)
 *   • Общий холст для мини-рисунков
 *   • Планы (Желания · Купоны · Свидания + «Решить за нас»)
 *   • Хроника (от 11 сентября 2026) + Уют (поддержка, французский, Геншин 5★, загрузка аватарок)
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
  const ST_DOODLES = 'liza_doodles_v1';
  const ST_DAILY = 'liza_daily_v1';
  const ST_RESIN = 'liza_resin_v1';
  const ST_PITY = 'liza_pity_v1';
  const ST_VOL = 'liza_vol_v1';

  let activeApplier = null;

  /* ---------- Тонкие 1.5px SVG-иконки (вместо спама эмодзи) ---------- */
  const ICO = {
    home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6.5h-5V21H4a1 1 0 0 1-1-1z"/></svg>',
    music: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
    tools: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/></svg>',
    plans: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l2.2 5.4L20 10l-4.5 3.6 1.4 5.9L12 16.3 7.1 19.5l1.4-5.9L4 10l5.8-1.6z"/></svg>',
    together: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
    spark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18M3 12h18M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg>',
    heart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20.5s-7.5-4.7-9.2-9.2C1.5 7.8 4 4.5 7.5 4.5c2 0 3.6 1.1 4.5 2.7.9-1.6 2.5-2.7 4.5-2.7 3.5 0 6 3.3 4.7 6.8-1.7 4.5-9.2 9.2-9.2 9.2z"/></svg>',
    shuffle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg>',
    play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l10-6.5z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>',
    vol: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.8 5.5a9 9 0 0 1 0 13"/></svg>',
    mute: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M22 9l-6 6M16 9l6 6"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>',
    download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m0 0l-4-4m4 4l4-4M4 19h16"/></svg>',
    send: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4z"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/></svg>',
    swap: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h16m0 0-4-4m4 4-4 4M20 16H4m0 0 4-4m-4 4 4 4"/></svg>',
    edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.8 2.8 0 0 1 4 4L7.5 20.5 2 22l1.5-5.5z"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg>',
    camera: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>',
  };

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

  function todayKey(nowDate) {
    const d = nowDate || new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function getGreeting(hour, name) {
    const n = name || 'Лиза';
    if (hour >= 5 && hour < 12) return `Bonjour, ${n}`;
    if (hour >= 12 && hour < 18) return `Coucou, ${n}`;
    if (hour >= 18 && hour < 23) return `Bonsoir, ${n}`;
    return `Bonne nuit, ${n}`;
  }

  function getDailyQuestion(questions, nowDate) {
    if (!questions || !questions.length) return '';
    const d = nowDate || new Date();
    const dayNum = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
    return questions[Math.abs(dayNum) % questions.length];
  }

  function getDailyFrench(items, nowDate) {
    if (!items || !items.length) return null;
    const d = nowDate || new Date();
    const dayNum = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
    return items[Math.abs(dayNum) % items.length];
  }

  /** Сжимает выбранное фото в квадратную JPEG-аватарку 256×256 */
  function fileToAvatarDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('read_failed'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('img_failed'));
        img.onload = () => {
          const size = 256;
          const c = document.createElement('canvas');
          c.width = c.height = size;
          const g = c.getContext('2d');
          const side = Math.min(img.width, img.height);
          const sx = (img.width - side) / 2;
          const sy = (img.height - side) / 2;
          g.drawImage(img, sx, sy, side, side, 0, 0, size, size);
          resolve(c.toDataURL('image/jpeg', 0.85));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function init(accessInfo) {
    const CFG = window.LOVE_CONFIG || {};
    const Cards = window.LoveCards;
    const Api = window.LoveApi;
    const Scene = window.LoveScene;
    const Gate = window.LoveGate;
    const Tools = window.LoveTools;
    const Themes = window.LoveThemes;
    const WishBanner = window.LoveWishBanner;

    const rootEl = document.getElementById('hub');
    const contentEl = document.getElementById('hub-content');
    const navEl = document.getElementById('hub-nav');
    const miniPlayerEl = document.getElementById('mini-player');
    const trackSheetEl = document.getElementById('track-sheet');
    const themeSheetEl = document.getElementById('theme-sheet');
    const themeBtn = document.getElementById('hub-theme-btn');
    const audioEl = document.getElementById('global-audio');
    const recapPill = document.getElementById('hub-recap-pill');
    const brandBtn = document.getElementById('hub-brand-btn');
    if (!rootEl || !contentEl || !navEl) return;

    const LANGS = [
      ['auto', 'Автоопределение'],
      ['ru', 'Русский'],
      ['fr', 'Французский'],
      ['en', 'Английский'],
      ['ja', 'Японский'],
      ['ko', 'Корейский'],
      ['de', 'Немецкий'],
      ['es', 'Испанский'],
      ['it', 'Итальянский'],
      ['zh-CN', 'Китайский'],
      ['pt', 'Португальский'],
      ['tr', 'Турецкий'],
      ['pl', 'Польский'],
      ['uk', 'Украинский'],
      ['cs', 'Чешский'],
      ['nl', 'Нидерландский'],
      ['sv', 'Шведский'],
      ['fi', 'Финский'],
      ['el', 'Греческий'],
      ['ar', 'Арабский'],
      ['he', 'Иврит'],
      ['hi', 'Хинди'],
      ['vi', 'Вьетнамский'],
      ['th', 'Тайский'],
      ['kk', 'Казахский'],
    ];
    const LANG_NAME = Object.fromEntries(LANGS);
    const QUICK_DST = [['fr', 'FR'], ['en', 'EN'], ['ru', 'RU'], ['ja', 'JA'], ['ko', 'KO'], ['de', 'DE'], ['es', 'ES'], ['zh-CN', 'ZH']];

    const frCard = (CFG.cards || []).find((c) => c.type === 'french') || { items: [] };
    const gCard = (CFG.cards || []).find((c) => c.type === 'genshin') || { items: [] };
    const comfortCard = (CFG.cards || []).find((c) => c.type === 'comfort') || { items: [] };
    const dailyItem = getDailyFrench(frCard.items);
    const initFrIdx = dailyItem ? Math.max(0, frCard.items.indexOf(dailyItem)) : 0;

    const params = new URLSearchParams(location.search);
    const rawInitTab = params.get('tab') || 'home';
    const initTab = rawInitTab === 'cozy' ? 'tools' : rawInitTab;
    const initSub = params.get('sub') || 'wishes';
    const initToolSub = params.get('tool') || 'french';
    const dk = todayKey();
    const todayQuestion = getDailyQuestion(CFG.dailyQuestions);
    const fortunesList = CFG.fortunes || [];
    const initFortuneIdx = fortunesList.length
      ? Math.abs(Math.floor(Date.UTC(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()) / 86400000)) % fortunesList.length
      : 0;
    const TABS = ['home', 'music', 'tools', 'plans', 'together'];
    const savedResin = readStore(ST_RESIN, { val: 80, at: Date.now() });
    const savedPity = readStore(ST_PITY, { primos: 3200, fates: 5, pity: 35, guaranteed: false });
    const savedVol = Number(readStore(ST_VOL, 0.85));
    const initVol = Number.isFinite(savedVol) ? Math.max(0, Math.min(1, savedVol)) : 0.85;

    const state = {
      role: (accessInfo && accessInfo.role) || 'liza',
      tab: TABS.includes(initTab) ? initTab : 'home',
      planSub: ['wishes', 'coupons', 'dates'].includes(initSub) ? initSub : 'wishes',
      toolSub: ['french', 'genshin'].includes(initToolSub) ? initToolSub : 'french',
      navDir: 'none',
      animateEntry: true,
      animateSub: false,
      counterMode: 0,
      counterAnim: false,
      pokeBubble: '',
      pokeAnim: false,
      pokeIdx: 0,
      fortuneIdx: initFortuneIdx,
      fortuneFlipped: params.get('fortune') === '1',
      coinMode: 'who',
      coinSpinning: false,
      coinPrevDeg: 0,
      coinDeg: 0,
      coinResult: '',
      // Музыка + полноэкранный плеер + громкость + живой текст
      tracks: [],
      vkMusicConfigured: false,
      musicQuery: '',
      musicSrc: 'all',
      musicSearching: false,
      musicResults: [],
      musicUrlFormOpen: false,
      musicUrlDraft: '',
      musicTitleDraft: '',
      musicArtistDraft: '',
      musicToast: '',
      nowPlaying: null, // { id?, title, artist, cover_url, srcUrl, rawAudioUrl, duration, is_full, source, triedProxy? }
      sheetOpen: false,
      miniVolOpen: false,
      volume: initVol,
      prevVolume: initVol > 0 ? initVol : 0.8,
      isPlaying: false,
      audioLoading: false,
      audioCurrent: 0,
      audioDuration: 0,
      lyricsLoading: false,
      lyricsSynced: [],
      lyricsPlain: '',
      lyricsActiveIdx: -1,
      // Инструменты (Универсальный переводчик, Геншин) + живые темы
      themeSheetOpen: params.get('themes') === '1',
      trSrc: 'auto',
      trDst: 'fr',
      trDraft: '',
      trResult: null,
      trBusy: false,
      trCopied: false,
      resinVal: savedResin.val,
      resinAt: savedResin.at,
      resinInput: String(savedResin.val),
      pityPrimos: String(savedPity.primos),
      pityFates: String(savedPity.fates),
      pityCur: String(savedPity.pity),
      pityGuar: Boolean(savedPity.guaranteed),
      adminNote: '',
      noteEditOpen: false,
      noteDraft: '',
      startDate: CFG.startDate || '2026-09-11',
      avatars: { kirill: '', liza: '' },
      localAvatars: { kirill: '', liza: '' },
      statuses: {},
      statusNoteDraft: '',
      gestureToast: '',
      daily: readStore(ST_DAILY, { day_key: dk, both_answered: false, my_answer: '', other_answered: false, other_answer: '' }),
      dailyDraft: '',
      doodles: readStore(ST_DOODLES, []),
      doodleCaption: '',
      doodleColor: '#f3efe8',
      editingDoodleId: null,
      editingDoodleBase: '',
      wishes: readStore(ST_WISHES, []),
      wishDraft: '',
      wishSent: false,
      coupons: readStore(ST_COUPONS, CFG.defaultCoupons || []),
      dates: readStore(ST_DATES, CFG.defaultDates || []),
      dateFilter: 'all',
      pickedDate: null,
      picking: false,
      dateFormOpen: false,
      dateDraftTitle: '',
      dateDraftDesc: '',
      dateDraftCat: 'home',
      memories: readStore(ST_MEMORIES, CFG.defaultMemories || []),
      memFormOpen: false,
      memDraftDate: 'Январь 2027',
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

    if (state.daily.day_key !== dk) {
      state.daily = { day_key: dk, both_answered: false, my_answer: '', other_answered: false, other_answer: '' };
    }

    // Состояние живого холста рисования (сохраняется между перерисовками вкладки «Вместе»)
    let strokes = [];

    function myName() { return state.role === 'kirill' ? (CFG.names.kirill || 'Кирилл') : (CFG.names.liza || 'Лиза'); }
    function otherName() { return state.role === 'kirill' ? (CFG.names.liza || 'Лиза') : (CFG.names.kirill || 'Кирилл'); }

    function avatarHtml(role, cls) {
      const names = CFG.names || { kirill: 'Кирилл', liza: 'Лиза' };
      const letter = (names[role] || role)[0].toUpperCase();
      const localUrl = state.localAvatars[role];
      const serverUrl = state.avatars[role] && Api ? Api.avatarUrl(role, state.avatars[role]) : '';
      const src = localUrl || serverUrl;
      return `<div class="av ${cls || ''}">${src ? `<img src="${esc(src)}" alt="${esc(names[role])}" onerror="this.parentNode.innerHTML='<span>${letter}</span>'">` : `<span>${letter}</span>`}</div>`;
    }

    function spark(ev, kind, power) {
      if (!Scene || !Scene.burst) return;
      let x = window.innerWidth / 2;
      let y = window.innerHeight / 2;
      if (ev && typeof ev.clientX === 'number' && ev.clientX > 0) { x = ev.clientX; y = ev.clientY; }
      Scene.burst(x, y, kind || 'gold', power || 0.8);
    }

    function haptic(kind) { if (Scene && Scene.haptic) Scene.haptic(kind || 'light'); }

    function applyServerState(st) {
      if (!st) return;
      if (st.forbidden && Gate) { Gate.showLock('not_allowed'); return; }
      if (st.role) state.role = st.role;
      if (typeof st.admin_note === 'string') state.adminNote = st.admin_note;
      if (typeof st.start_date === 'string' && st.start_date) state.startDate = st.start_date;
      if (st.statuses && typeof st.statuses === 'object') state.statuses = st.statuses;
      if (st.daily && st.daily.day_key === dk) { state.daily = st.daily; writeStore(ST_DAILY, st.daily); }
      if (Array.isArray(st.doodles)) { state.doodles = st.doodles; writeStore(ST_DOODLES, st.doodles); }
      if (Array.isArray(st.tracks)) state.tracks = st.tracks;
      if (typeof st.vk_music_configured === 'boolean') state.vkMusicConfigured = st.vk_music_configured;
      if (Array.isArray(st.wishes)) { state.wishes = st.wishes; writeStore(ST_WISHES, st.wishes); }
      if (Array.isArray(st.coupons) && st.coupons.length) { state.coupons = st.coupons; writeStore(ST_COUPONS, st.coupons); }
      if (Array.isArray(st.dates) && st.dates.length) { state.dates = st.dates; writeStore(ST_DATES, st.dates); }
      if (Array.isArray(st.memories) && st.memories.length) { state.memories = st.memories; writeStore(ST_MEMORIES, st.memories); }
      if (typeof st.hugs === 'number' && st.hugs >= state.hugs) { state.hugs = st.hugs; writeStore(ST_HUGS, st.hugs); }
      if (Array.isArray(st.french_favs)) { state.frenchFavs = st.french_favs; writeStore(ST_FRENCH, st.french_favs); }
      if (Array.isArray(st.genshin_pulled)) { state.genshinPulled = st.genshin_pulled; writeStore(ST_GENSHIN, st.genshin_pulled); }
      if (st.avatars && typeof st.avatars === 'object') {
        state.avatars = st.avatars;
        if (Gate && Gate.applySplashAvatars) Gate.applySplashAvatars(st.avatars, Api);
      }
      if (Scene && Scene.applyDeckState) Scene.applyDeckState(st);
      render();
    }
    activeApplier = applyServerState;

    function sendEvent(type, payload, opts) {
      if (!Api) return Promise.resolve(null);
      return Api.sendEvent(type, payload, opts).then((res) => {
        if (res && res.forbidden && Gate) { Gate.showLock('not_allowed'); return null; }
        if (res && res.state) applyServerState(res.state);
        return res;
      });
    }

    /* ---------------- 4 чистые вкладки без нейрослопа ---------------- */

    function sectionCls() {
      if (!state.animateEntry) return 'hub-section';
      if (state.navDir === 'right') return 'hub-section anim-in dir-right';
      if (state.navDir === 'left') return 'hub-section anim-in dir-left';
      return 'hub-section anim-in';
    }

    function renderHome() {
      const greeting = getGreeting(new Date().getHours(), myName());
      const modes = Gate && Gate.calcCounterModes ? Gate.calcCounterModes(state.startDate) : [];
      const curMode = modes.length ? modes[state.counterMode % modes.length] : null;
      const noteText = state.adminNote || CFG.defaultNote || '';
      const stK = state.statuses.kirill;
      const stL = state.statuses.liza;
      const mySt = state.statuses[state.role];
      const latestDoodle = state.doodles[0] || null;
      const d = state.daily;
      const fortune = fortunesList.length ? fortunesList[state.fortuneIdx % fortunesList.length] : null;
      const partnerRole = state.role === 'kirill' ? 'liza' : 'kirill';
      const coinFront = state.coinMode === 'who' ? (CFG.names.kirill || 'Кирилл')[0] : 'Да';
      const coinBack = state.coinMode === 'who' ? (CFG.names.liza || 'Лиза')[0] : 'Нет';

      const renderPerson = (role, st) => {
        const isPartner = role === partnerRole;
        const name = CFG.names[role] || (role === 'kirill' ? 'Кирилл' : 'Лиза');
        return `
          <div class="pair-person${!isPartner ? ' me' : ' partner-tap'}${isPartner && state.pokeAnim ? ' poke-pop' : ''}"${isPartner ? ' data-hub="poke-partner" role="button" tabindex="0"' : ''}>
            ${isPartner && state.pokeBubble ? `<span class="poke-bubble">${esc(state.pokeBubble)}</span>` : ''}
            ${avatarHtml(role, 'av-md')}
            <div class="pp-info">
              <div class="pp-name">${esc(name)}${isPartner ? '<span class="tap-dot" aria-hidden="true"></span>' : ''}</div>
              <div class="pp-status">${st ? esc(st.mood_label) : 'рядом'}</div>
              ${isPartner ? '<div class="pp-hint">нажми · тук-тук</div>' : ''}
            </div>
          </div>
        `;
      };

      const statusNotes = [
        stK && stK.note ? { who: CFG.names.kirill || 'Кирилл', text: stK.note } : null,
        stL && stL.note ? { who: CFG.names.liza || 'Лиза', text: stL.note } : null,
      ].filter(Boolean);

      return `
        <section class="${sectionCls()}">
          <div class="editorial-hero stagger" style="--i:0">
            <h1 class="serif-title">${esc(greeting)}</h1>
            ${curMode ? `
              <button type="button" class="hero-counter${state.counterAnim ? ' flip-in' : ''}" id="together-counter" data-hub="cycle-counter" aria-label="Показать другой факт">
                <span class="hc-main">${esc(curMode.main)}</span>
                <span class="dot-sep">·</span>
                <span class="mono-dim">${esc(curMode.sub)}</span>
                <span class="hc-dots" aria-hidden="true">${modes.map((_, i) => `<i class="${i === (state.counterMode % modes.length) ? 'on' : ''}"></i>`).join('')}</span>
              </button>
            ` : ''}
          </div>

          <!-- Двое: живые статусы обоих + полное чтение длинных подписей -->
          <div class="card stagger" style="--i:1">
            <div class="card-head-row">
              <span class="label">Сейчас</span>
              <span class="hint-sm">обнови статус или нажми на ${partnerRole === 'liza' ? 'Лизу' : 'Кирилла'}</span>
            </div>
            <div class="pair-grid">
              ${renderPerson('kirill', stK)}
              ${renderPerson('liza', stL)}
            </div>
            ${statusNotes.length ? `
              <div class="status-notes-strip">
                ${statusNotes.map((n) => `
                  <div class="sn-row"><span class="sn-who">${esc(n.who)}:</span> <span class="sn-text">«${esc(n.text)}»</span></div>
                `).join('')}
              </div>
            ` : ''}
            <div class="chip-row">
              ${(CFG.moods || []).map((m) => `
                <button type="button" class="pill${mySt && mySt.mood_id === m.id ? ' on' : ''}" data-hub="pick-mood" data-id="${esc(m.id)}">${esc(m.label)}</button>
              `).join('')}
            </div>
            <input type="text" class="field subtle" data-bind="statusNoteDraft" maxlength="100"
              placeholder="короткая строка к статусу…" value="${esc(state.statusNoteDraft)}">
          </div>

          <!-- Записка дня -->
          <div class="card card-paper stagger" style="--i:2">
            <div class="card-head-row">
              <span class="label accent">Записка дня</span>
              ${state.role === 'kirill' ? `<button type="button" class="icon-btn" data-hub="toggle-note-edit" aria-label="Изменить">${ICO.edit}</button>` : ''}
            </div>
            ${state.noteEditOpen ? `
              <div class="stack-sm">
                <input type="text" class="field" data-bind="noteDraft" maxlength="240" placeholder="напиши пару тёплых строк…" value="${esc(state.noteDraft)}">
                <button type="button" class="btn-accent" data-hub="save-note">Сохранить записку</button>
              </div>
            ` : `<p class="editorial-quote">${esc(noteText)}</p>`}
          </div>

          <!-- 3D-карта «Знак дня» (нажми, чтобы перевернуть) -->
          ${fortune ? `
            <div class="fortune-wrap stagger" style="--i:3">
              <div class="fortune-card${state.fortuneFlipped ? ' flipped' : ''}" id="fortune-card" data-hub="flip-fortune" role="button" tabindex="0">
                <div class="fortune-face fortune-front">
                  <div class="ff-top">
                    <span class="label accent">Знак дня</span>
                    <span class="mono-dim">переверни</span>
                  </div>
                  <div class="ff-center">
                    <span class="ff-star" aria-hidden="true">${ICO.spark}</span>
                    <div class="ff-title">Нажми, чтобы открыть</div>
                    <div class="ff-sub">маленький знак или квест для нас двоих</div>
                  </div>
                </div>
                <div class="fortune-face fortune-back">
                  <div class="ff-top">
                    <span class="label rose" id="fortune-tag">${esc(fortune.tag)}</span>
                    <button type="button" class="link-btn" data-hub="next-fortune">ещё знак ↻</button>
                  </div>
                  <p class="ff-quote" id="fortune-quote">${esc(fortune.text)}</p>
                </div>
              </div>
            </div>
          ` : ''}

          <!-- 3D Монетка для двоих (споры за секунду: Кирилл/Лиза или Да/Нет) -->
          <div class="card coin-card stagger" style="--i:4">
            <div class="coin-row">
              <button type="button" class="coin-stage" data-hub="flip-coin" aria-label="Подбросить монетку">
                <span class="coin-disc${state.coinSpinning ? ' spinning' : ''}" id="coin-disc" style="--coin-from:${state.coinPrevDeg}deg;--coin-to:${state.coinDeg}deg">
                  <span class="coin-face cf-front">${esc(coinFront)}</span>
                  <span class="coin-face cf-back">${esc(coinBack)}</span>
                </span>
              </button>
              <div class="coin-body">
                <div class="coin-head">
                  <span class="label">Монетка</span>
                  <div class="coin-modes">
                    <button type="button" class="cm-btn${state.coinMode === 'who' ? ' on' : ''}" data-hub="coin-mode" data-mode="who">Кто?</button>
                    <button type="button" class="cm-btn${state.coinMode === 'yesno' ? ' on' : ''}" data-hub="coin-mode" data-mode="yesno">Да·Нет</button>
                  </div>
                </div>
                <div class="coin-verdict" id="coin-verdict">${state.coinSpinning ? 'летит в воздухе…' : (state.coinResult || (state.coinMode === 'who' ? 'Кто сегодня выбирает?' : 'Брось, чтобы решить'))}</div>
              </div>
              <button type="button" class="coin-go" data-hub="flip-coin">Бросить</button>
            </div>
          </div>

          <!-- Вопрос дня для двоих (слепое раскрытие) -->
          <div class="card stagger" style="--i:5">
            <div class="card-head-row">
              <span class="label">Вопрос дня для двоих</span>
              <span class="hint-sm">${d.both_answered ? 'открыто' : (d.my_answer ? 'ждём второй ответ' : 'отвечают оба')}</span>
            </div>
            <h2 class="q-title">${esc(todayQuestion)}</h2>
            ${d.both_answered ? `
              <div class="qa-reveal">
                <div class="qa-ans">
                  ${avatarHtml('kirill', 'av-xs')}
                  <div><div class="qa-who">${esc(CFG.names.kirill)}</div><p>${esc(d.kirill_answer || d.my_answer)}</p></div>
                </div>
                <div class="qa-ans">
                  ${avatarHtml('liza', 'av-xs')}
                  <div><div class="qa-who">${esc(CFG.names.liza)}</div><p>${esc(d.liza_answer || d.other_answer)}</p></div>
                </div>
              </div>
            ` : d.my_answer ? `
              <div class="qa-sealed">
                <div class="qa-mine">Твой ответ: «${esc(d.my_answer)}»</div>
                <div class="qa-wait">Ответ ${state.role === 'kirill' ? 'Лизы' : 'Кирилла'} откроется сразу, как только оба ответят.</div>
              </div>
            ` : `
              <div class="stack-sm">
                <input type="text" class="field" data-bind="dailyDraft" maxlength="320" placeholder="твой честный ответ…" value="${esc(state.dailyDraft)}">
                <button type="button" class="btn-accent" data-hub="send-daily">Сохранить ответ</button>
              </div>
            `}
          </div>

          <!-- Прикосновение (4 жеста + кнопка «Удержи, чтобы согреть») -->
          <div class="card stagger" style="--i:6">
            <div class="card-head-row">
              <span class="label rose">Прикосновение</span>
              <span class="mono-dim">${state.hugs}</span>
            </div>
            <div class="gesture-grid">
              ${(CFG.gestures || []).map((g) => `
                <button type="button" class="gesture-btn" data-hub="gesture" data-label="${esc(g.label)}">${esc(g.label)}</button>
              `).join('')}
            </div>
            <button type="button" class="hold-warmth-btn" id="hold-warmth-btn" style="--hold-p:0">
              <span class="hw-fill" aria-hidden="true"></span>
              <span class="hw-inner">
                <span class="hw-ico" aria-hidden="true">${ICO.heart}</span>
                <span class="hw-text">Удержи — отправить тёплую волну</span>
              </span>
            </button>
            ${state.gestureToast ? `<div class="soft-toast">${esc(state.gestureToast)}</div>` : ''}
          </div>

          ${latestDoodle ? `
            <div class="card stagger" style="--i:7">
              <div class="card-head-row">
                <span class="label">Последний рисунок</span>
                <button type="button" class="link-btn" data-hub="goto-tab" data-tab="together">нарисовать →</button>
              </div>
              <div class="doodle-frame">
                <img src="${latestDoodle.image_data}" alt="Рисунок">
              </div>
              <div class="doodle-meta">${esc(latestDoodle.author)}${latestDoodle.caption ? ` · «${esc(latestDoodle.caption)}»` : ''}</div>
            </div>
          ` : ''}

          <!-- Итоги 2026 (отдельная памятная глава со всеми 9 карточками) -->
          <div class="card card-recap stagger" style="--i:8">
            <div class="card-head-row">
              <span class="label accent">Архив · 2026</span>
            </div>
            <h2 class="serif-sub">Итоги 2026 года</h2>
            <p class="muted-p">Новогодняя открытка с ёлкой из слов и вся колода из 9 памятных карточек.</p>
            <button type="button" class="btn-outline" data-hub="open-recap"><span class="btn-ico">${ICO.play}</span>Открыть «Итоги 2026»</button>
          </div>
        </section>
      `;
    }

    function renderPlansTab() {
      const sub = state.planSub;
      let inner = '';

      if (sub === 'wishes') {
        inner = `
          <div class="card">
            <span class="label accent">Желания</span>
            <h2 class="serif-sub">Загадай желание</h2>
            <p class="muted-p">Маленькие радости, подарки или мечты — пусть хранятся здесь.</p>
            ${state.wishSent ? `
              <div class="soft-done">
                <p>Сохранено среди звёзд.</p>
                <button type="button" class="link-btn" data-hub="reset-wish">добавить ещё одно</button>
              </div>
            ` : `
              <div class="stack-sm">
                <input type="text" class="field" data-bind="wishDraft" maxlength="200" placeholder="чего хочется сейчас…" value="${esc(state.wishDraft)}">
                <button type="button" class="btn-accent" data-hub="send-wish">Сохранить желание</button>
              </div>
            `}
          </div>

          <div class="list-stack">
            ${state.wishes.length ? state.wishes.map((w) => `
              <div class="list-row${w.status === 'done' ? ' done' : ''}">
                <div class="lr-main">
                  <div class="lr-title">${w.status === 'done' ? '<span class="done-mark">✓</span> ' : ''}${esc(w.text)}</div>
                  ${w.admin_reply ? `<div class="lr-reply">${esc(w.admin_reply)}</div>` : ''}
                </div>
                ${state.role === 'kirill' && w.status !== 'done' && w.id ? `
                  <button type="button" class="icon-btn" data-hub="mark-wish-done" data-id="${w.id}" aria-label="Исполнено">${ICO.check}</button>
                ` : ''}
              </div>
            `).join('') : '<div class="empty-note">Список пока пуст</div>'}
          </div>
        `;
      } else if (sub === 'coupons') {
        inner = `
          <div class="card">
            <span class="label accent">Купоны</span>
            <p class="muted-p">Выбирай любой, когда захочется.</p>
            <div class="voucher-list">
              ${state.coupons.map((c) => {
                const st = c.status || 'available';
                const lbl = st === 'done' ? 'исполнено' : (st === 'active' ? 'ждёт тебя' : 'взять');
                return `
                  <button type="button" class="voucher st-${st}" data-hub="toggle-coupon" data-id="${esc(c.id)}">
                    <div class="v-body">
                      <div class="v-title">${esc(c.title)}</div>
                      ${c.desc ? `<div class="v-desc">${esc(c.desc)}</div>` : ''}
                    </div>
                    <span class="v-tag">${lbl}</span>
                  </button>
                `;
              }).join('')}
            </div>
          </div>
        `;
      } else {
        const cats = [['all', 'Все'], ['home', 'Дома'], ['walk', 'Прогулка'], ['games', 'Игры']];
        const filtered = state.dates.filter((d) => state.dateFilter === 'all' || (d.category || 'any') === state.dateFilter);
        inner = `
          <!-- «Решить за нас» — выбор плана на вечер -->
          <div class="card card-paper">
            <div class="card-head-row">
              <span class="label accent">Решить за нас</span>
              <span class="hint-sm">план на вечер</span>
            </div>
            <div class="chip-row">
              ${cats.map(([k, lbl]) => `<button type="button" class="pill${state.dateFilter === k ? ' on' : ''}" data-hub="date-filter" data-cat="${k}">${lbl}</button>`).join('')}
            </div>
            ${state.pickedDate ? `
              <div class="picked-box${state.picking ? ' pulse-soft' : ''}">
                <div class="pb-title">${esc(state.pickedDate.title)}</div>
                ${state.pickedDate.desc ? `<div class="pb-desc">${esc(state.pickedDate.desc)}</div>` : ''}
              </div>
              <div class="two-btns">
                <button type="button" class="btn-outline" data-hub="pick-random"><span class="btn-ico">${ICO.shuffle}</span>Ещё вариант</button>
                <button type="button" class="btn-accent" data-hub="confirm-picked">Договорились</button>
              </div>
            ` : `
              <button type="button" class="btn-outline" data-hub="pick-random"><span class="btn-ico">${ICO.shuffle}</span>Выбрать случайно</button>
            `}
          </div>

          <div class="card">
            <div class="card-head-row">
              <span class="label">Копилка идей</span>
              <button type="button" class="link-btn" data-hub="toggle-date-form">${state.dateFormOpen ? 'закрыть' : '+ добавить'}</button>
            </div>
            ${state.dateFormOpen ? `
              <div class="stack-sm form-pad">
                <input type="text" class="field" data-bind="dateDraftTitle" maxlength="90" placeholder="Куда сходим или чем займёмся…" value="${esc(state.dateDraftTitle)}">
                <input type="text" class="field" data-bind="dateDraftDesc" maxlength="140" placeholder="Короткое описание…" value="${esc(state.dateDraftDesc)}">
                <button type="button" class="btn-accent" data-hub="save-date">Добавить в список</button>
              </div>
            ` : ''}
            <div class="voucher-list">
              ${filtered.map((d) => {
                const st = d.status || 'idea';
                const lbl = st === 'done' ? 'сбылось' : (st === 'want' ? 'хочу скоро' : 'выбрать');
                return `
                  <button type="button" class="voucher st-${st}" data-hub="toggle-date" data-id="${esc(d.id)}">
                    <div class="v-body">
                      <div class="v-title">${esc(d.title)}</div>
                      ${d.desc ? `<div class="v-desc">${esc(d.desc)}</div>` : ''}
                    </div>
                    <span class="v-tag">${lbl}</span>
                  </button>
                `;
              }).join('')}
            </div>
          </div>
        `;
      }

      const segIdx = sub === 'wishes' ? 0 : (sub === 'coupons' ? 1 : 2);
      return `
        <section class="${sectionCls()}">
          <div class="seg-tabs" style="--seg-idx:${segIdx}">
            <div class="seg-thumb" aria-hidden="true"></div>
            <button type="button" class="seg-tab${sub === 'wishes' ? ' active' : ''}" data-hub="set-sub" data-sub="wishes">Желания</button>
            <button type="button" class="seg-tab${sub === 'coupons' ? ' active' : ''}" data-hub="set-sub" data-sub="coupons">Купоны</button>
            <button type="button" class="seg-tab${sub === 'dates' ? ' active' : ''}" data-hub="set-sub" data-sub="dates">Свидания</button>
          </div>
          <div class="sub-pane${state.animateSub ? ' sub-enter' : ''}">${inner}</div>
        </section>
      `;
    }

    function renderTogetherTab() {
      const palette = ['#f3efe8', '#d6b889', '#d47488', '#7ec4a8', '#8cb4e8'];
      return `
        <section class="${sectionCls()}">
          <!-- Общий холст для рисунков (поддерживает редактирование уже сохранённых) -->
          <div class="card">
            <div class="card-head-row">
              <span class="label accent">${state.editingDoodleId ? 'Редактирование рисунка' : 'Общий холст'}</span>
              ${state.editingDoodleId
                ? `<button type="button" class="link-btn" data-hub="doodle-cancel-edit">отмена</button>`
                : `<span class="hint-sm">нарисуй что-нибудь друг другу</span>`}
            </div>
            <div class="sketch-wrap">
              <canvas id="sketch-canvas" class="sketch-canvas" width="600" height="340"></canvas>
            </div>
            <div class="sketch-tools">
              <div class="swatch-row">
                ${palette.map((col) => `
                  <button type="button" class="swatch${state.doodleColor === col ? ' on' : ''}" data-hub="sketch-color" data-color="${col}" style="background:${col}" aria-label="Цвет"></button>
                `).join('')}
              </div>
              <div class="sketch-btns">
                <button type="button" class="link-btn" data-hub="sketch-undo">назад</button>
                <button type="button" class="link-btn" data-hub="sketch-clear">очистить</button>
              </div>
            </div>
            <div class="stack-sm">
              <input type="text" class="field subtle" data-bind="doodleCaption" maxlength="80" placeholder="подпись к рисунку (необязательно)…" value="${esc(state.doodleCaption)}">
              <button type="button" class="btn-accent" data-hub="sketch-save">${state.editingDoodleId ? 'Сохранить изменения' : 'Оставить на экране'}</button>
            </div>
          </div>

          ${state.doodles.length ? `
            <div class="card">
              <div class="card-head-row">
                <span class="label">Галерея рисунков</span>
                <span class="mono-dim">${state.doodles.length}</span>
              </div>
              <div class="doodle-strip">
                ${state.doodles.map((d) => `
                  <div class="doodle-card${state.editingDoodleId === d.id ? ' editing' : ''}">
                    <img src="${d.image_data}" alt="Рисунок">
                    <div class="dc-foot">
                      <div class="dc-cap"><b>${esc(d.author)}</b>${d.caption ? ` · ${esc(d.caption)}` : ''}</div>
                      <div class="dc-acts">
                        <button type="button" class="dc-btn" data-hub="doodle-edit" data-id="${d.id}" title="Редактировать" aria-label="Редактировать">${ICO.edit}</button>
                        <button type="button" class="dc-btn del" data-hub="doodle-delete" data-id="${d.id}" title="Удалить" aria-label="Удалить">${ICO.trash}</button>
                      </div>
                    </div>
                  </div>
                `).join('')}
              </div>
            </div>
          ` : ''}

          <!-- Хроника моментов -->
          <div class="card">
            <div class="card-head-row">
              <span class="label">Наша хроника</span>
              <button type="button" class="link-btn" data-hub="toggle-mem-form">${state.memFormOpen ? 'закрыть' : '+ момент'}</button>
            </div>
            ${state.memFormOpen ? `
              <div class="stack-sm form-pad">
                <input type="text" class="field" data-bind="memDraftDate" maxlength="20" placeholder="Когда (например Январь 2027)…" value="${esc(state.memDraftDate)}">
                <input type="text" class="field" data-bind="memDraftTitle" maxlength="90" placeholder="Заголовок момента…" value="${esc(state.memDraftTitle)}">
                <input type="text" class="field" data-bind="memDraftText" maxlength="240" placeholder="Коротко о том дне…" value="${esc(state.memDraftText)}">
                <button type="button" class="btn-accent" data-hub="save-mem">Сохранить в хронику</button>
              </div>
            ` : ''}
            <div class="chronicle">
              ${state.memories.map((m) => `
                <div class="ch-item">
                  <div class="ch-date">${esc(m.date_label || '2026')}</div>
                  <div class="ch-title">${esc(m.title)}</div>
                  ${m.text ? `<p class="ch-text">${esc(m.text)}</p>` : ''}
                </div>
              `).join('')}
            </div>
          </div>

          <!-- Наши аватарки -->
          <div class="card">
            <span class="label">Наши аватарки</span>
            <p class="muted-p">Показываются на экране приветствия и в статусе.</p>
            <div class="av-upload-row">
              <label class="av-upload-btn">
                ${avatarHtml('kirill', 'av-sm')}
                <span>${esc(CFG.names.kirill)}</span>
                <span class="av-up-ico">${ICO.camera}</span>
                <input type="file" accept="image/*" hidden data-avatar-role="kirill">
              </label>
              <label class="av-upload-btn">
                ${avatarHtml('liza', 'av-sm')}
                <span>${esc(CFG.names.liza)}</span>
                <span class="av-up-ico">${ICO.camera}</span>
                <input type="file" accept="image/*" hidden data-avatar-role="liza">
              </label>
            </div>
          </div>
        </section>
      `;
    }

    /* ---------------- Вкладка «Музыка» (поиск по API, плеер, скачивание) ---------------- */
    function renderMusicTab() {
      const fmtDur = Tools ? Tools.formatTimeMMSS : (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
      const srcs = state.vkMusicConfigured
        ? [['all', 'Все'], ['vk', 'VK Music'], ['audius', 'Audius'], ['deezer', 'Deezer']]
        : [['all', 'Все'], ['audius', 'Полные'], ['deezer', 'Каталог']];

      return `
        <section class="${sectionCls()}">
          <div class="card stagger" style="--i:0">
            <div class="card-head-row">
              <span class="label accent">${state.vkMusicConfigured ? 'Поиск песен · VK Music' : 'Поиск песен по API'}</span>
              <button type="button" class="link-btn" data-hub="toggle-url-form">${state.musicUrlFormOpen ? 'закрыть' : '+ по ссылке'}</button>
            </div>
            <div class="search-row">
              <input type="text" class="field" data-bind="musicQuery" maxlength="100" placeholder="Название или исполнитель (например Stromae)…" value="${esc(state.musicQuery)}">
              <button type="button" class="btn-go" data-hub="music-search" ${state.musicSearching ? 'disabled' : ''}>${state.musicSearching ? '…' : 'Найти'}</button>
            </div>
            <div class="chip-row">
              ${srcs.map(([k, lbl]) => `<button type="button" class="pill${state.musicSrc === k ? ' on' : ''}" data-hub="music-src" data-src="${k}">${lbl}</button>`).join('')}
              ${state.vkMusicConfigured ? `<button type="button" class="pill" data-hub="music-vk-recs">✦ Рекомендации VK</button>` : ''}
            </div>
            ${!state.vkMusicConfigured && state.role === 'kirill' ? `
              <div class="ai-notice">
                Для поиска полных треков из ВК добавь <code>VK_TOKEN</code> (или <code>VK_MUSIC_API_URL</code>) в <code>bot/.env</code> и перезапусти бота.
              </div>
            ` : ''}

            ${state.musicUrlFormOpen ? `
              <div class="stack-sm form-pad">
                <input type="url" class="field subtle" data-bind="musicUrlDraft" placeholder="Прямая ссылка на .mp3 / .m4a…" value="${esc(state.musicUrlDraft)}">
                <div class="two-btns">
                  <input type="text" class="field subtle" data-bind="musicArtistDraft" maxlength="80" placeholder="Исполнитель" value="${esc(state.musicArtistDraft)}">
                  <input type="text" class="field subtle" data-bind="musicTitleDraft" maxlength="100" placeholder="Название" value="${esc(state.musicTitleDraft)}">
                </div>
                <button type="button" class="btn-accent" data-hub="music-add-url">Добавить трек</button>
              </div>
            ` : ''}

            ${state.musicResults.length ? `
              <div class="track-list">
                ${state.musicResults.map((r, i) => {
                  const playingThis = state.nowPlaying && state.nowPlaying.rawAudioUrl === r.audio_url && state.isPlaying;
                  const dlUrl = Api && Api.directDownloadUrl ? Api.directDownloadUrl(r) : '';
                  return `
                    <div class="track-item${playingThis ? ' active' : ''}">
                      <button type="button" class="track-cover" data-hub="music-preview" data-idx="${i}" aria-label="Слушать">
                        ${r.cover_url ? `<img src="${esc(r.cover_url)}" alt="">` : `<span class="tc-ico">${ICO.music}</span>`}
                        <span class="tc-play">${playingThis ? ICO.pause : ICO.play}</span>
                      </button>
                      <button type="button" class="track-meta track-open-btn" data-hub="music-open-res" data-idx="${i}">
                        <div class="tm-title">${esc(r.title)}</div>
                        <div class="tm-sub">${esc(r.artist || r.source)}${r.duration ? ` · ${fmtDur(r.duration)}` : ''} · <span class="badge-sm${r.is_full ? ' full' : ''}">${r.is_full ? 'полная' : '30 сек'}</span></div>
                      </button>
                      <div class="track-btns">
                        ${dlUrl ? `<a class="icon-btn" href="${esc(dlUrl)}" download title="Скачать напрямую" aria-label="Скачать">${ICO.download}</a>` : ''}
                        <button type="button" class="icon-btn" data-hub="music-send-direct" data-idx="${i}" title="Отправить в Telegram" aria-label="В Telegram">${ICO.send}</button>
                        <button type="button" class="icon-btn accent" data-hub="music-add-res" data-idx="${i}" title="В плейлист" aria-label="В плейлист">${ICO.plus}</button>
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            ` : ''}
            ${state.musicToast ? `<div class="soft-toast">${esc(state.musicToast)}</div>` : ''}
            <p class="hint-tip">Нажми на название трека, чтобы открыть полный плеер с текстом и громкостью. Или просто перешли MP3 боту.</p>
          </div>

          <div class="card stagger" style="--i:1">
            <div class="card-head-row">
              <span class="label">Наш плейлист</span>
              <span class="mono-dim">${state.tracks.length}</span>
            </div>
            ${state.tracks.length ? `
              <div class="track-list">
                ${state.tracks.map((tr) => {
                  const isCur = state.nowPlaying && state.nowPlaying.id === tr.id;
                  const playingThis = isCur && state.isPlaying;
                  const dlUrl = Api && Api.trackDownloadUrl ? Api.trackDownloadUrl(tr.id) : '';
                  const pct = isCur && state.audioDuration > 0 ? Math.min(100, (state.audioCurrent / state.audioDuration) * 100) : 0;
                  return `
                    <div class="track-item saved${isCur ? ' active' : ''}">
                      <button type="button" class="track-cover" data-hub="track-play" data-id="${tr.id}" aria-label="Играть">
                        ${tr.cover_url ? `<img src="${esc(tr.cover_url)}" alt="">` : `<span class="tc-ico">${ICO.music}</span>`}
                        <span class="tc-play">${playingThis ? ICO.pause : ICO.play}</span>
                      </button>
                      <button type="button" class="track-meta track-open-btn" data-hub="track-open" data-id="${tr.id}">
                        <div class="tm-title">${esc(tr.title)}</div>
                        <div class="tm-sub">${esc(tr.artist || 'Трек')}${tr.duration ? ` · ${fmtDur(tr.duration)}` : ''} · <span class="badge-sm${tr.is_full ? ' full' : ''}">${tr.is_full ? 'полная' : 'отрывок'}</span></div>
                        ${isCur ? `<div class="track-prog"><i style="width:${pct.toFixed(1)}%"></i></div>` : ''}
                      </button>
                      <div class="track-btns">
                        ${dlUrl ? `<a class="icon-btn" href="${esc(dlUrl)}" download title="Скачать файл" aria-label="Скачать">${ICO.download}</a>` : ''}
                        <button type="button" class="icon-btn" data-hub="track-send-tg" data-id="${tr.id}" title="Отправить в Telegram" aria-label="В Telegram">${ICO.send}</button>
                        <button type="button" class="icon-btn dim" data-hub="track-delete" data-id="${tr.id}" title="Удалить" aria-label="Удалить">${ICO.trash}</button>
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            ` : `<p class="empty-note">Плейлист пока пуст — найди любимый трек выше или перешли MP3 боту.</p>`}
          </div>
        </section>
      `;
    }

    /* ---------------- Вкладка «Помощник» (Переводчик всех языков · Геншин) ---------------- */
    function renderToolsTab() {
      const sub = state.toolSub === 'genshin' ? 'genshin' : 'french';
      const segIdx = sub === 'french' ? 0 : 1;
      let inner = '';

      if (sub === 'french') {
        const frItem = (frCard.items || [])[state.frenchIdx] || null;
        const isFrFav = state.frenchFavs.includes(state.frenchIdx);
        const comfortText = (comfortCard.items || [])[state.comfortIdx] || '';
        const dstOpts = LANGS.filter(([code]) => code !== 'auto');
        const detName = state.trResult && state.trResult.detected ? (LANG_NAME[state.trResult.detected] || state.trResult.detected.toUpperCase()) : '';
        inner = `
          <div class="card card-paper">
            <div class="card-head-row">
              <span class="label accent">Переводчик · все языки</span>
              ${detName ? `<span class="hint-sm">язык: ${esc(detName)}</span>` : '<span class="hint-sm">24+ языка</span>'}
            </div>
            <div class="tr-lang-bar">
              <select class="lang-select" data-bind="trSrc" aria-label="Исходный язык">
                ${LANGS.map(([code, lbl]) => `<option value="${esc(code)}"${state.trSrc === code ? ' selected' : ''}>${esc(lbl)}</option>`).join('')}
              </select>
              <button type="button" class="icon-btn" data-hub="tr-swap" title="Поменять языки" aria-label="Поменять языки">${ICO.swap}</button>
              <select class="lang-select" data-bind="trDst" aria-label="Язык перевода">
                ${dstOpts.map(([code, lbl]) => `<option value="${esc(code)}"${state.trDst === code ? ' selected' : ''}>${esc(lbl)}</option>`).join('')}
              </select>
            </div>
            <div class="chip-row">
              ${QUICK_DST.map(([code, short]) => `<button type="button" class="pill${state.trDst === code ? ' on' : ''}" data-hub="tr-dst" data-lang="${code}">${short}</button>`).join('')}
            </div>
            <div class="stack-sm">
              <textarea class="field tr-area" rows="2" data-bind="trDraft" maxlength="1000" placeholder="Введи любой текст для перевода…">${esc(state.trDraft)}</textarea>
              <button type="button" class="btn-accent" data-hub="tr-go" ${state.trBusy ? 'disabled' : ''}>${state.trBusy ? 'Перевожу…' : `Перевести → ${esc(LANG_NAME[state.trDst] || state.trDst)}`}</button>
            </div>
            ${state.trResult ? `
              <div class="tr-box">
                <div class="tr-main">${esc(state.trResult.translated)}</div>
                ${state.trResult.alternatives && state.trResult.alternatives.length ? `
                  <div class="tr-alts">Варианты: ${state.trResult.alternatives.map((a) => esc(a)).join(' · ')}</div>
                ` : ''}
                <div class="tr-foot-acts">
                  <button type="button" class="pill-mini" data-hub="tr-speak"><span class="btn-ico">${ICO.vol}</span>Озвучить</button>
                  <button type="button" class="pill-mini" data-hub="tr-copy">${state.trCopied ? '✓ Скопировано' : 'Копировать'}</button>
                </div>
              </div>
            ` : ''}
          </div>

          ${frItem ? `
            <div class="card">
              <div class="card-head-row">
                <span class="label">Un peu de français</span>
                <span class="mono-dim">${state.frenchIdx + 1}/${frCard.items.length}</span>
              </div>
              <div class="fr-display">«${esc(frItem.fr)}»</div>
              <div class="fr-pron">[ ${esc(frItem.pron)} ]</div>
              <div class="fr-ru">${esc(frItem.ru)}</div>
              <div class="two-btns">
                <button type="button" class="btn-outline${isFrFav ? ' liked' : ''}" data-hub="fav-french">${isFrFav ? '♥ В любимых' : '♡ Нравится'}</button>
                <button type="button" class="btn-outline" data-hub="next-french">Другая →</button>
              </div>
            </div>
          ` : ''}

          <div class="card">
            <span class="label rose">Если устала</span>
            <p class="editorial-quote">${esc(comfortText)}</p>
            <button type="button" class="btn-outline" data-hub="next-comfort">Другие слова</button>
          </div>
        `;
      } else {
        const resin = Tools ? Tools.calcResin(state.resinVal, state.resinAt) : null;
        const pity = Tools ? Tools.calcPity(state.pityPrimos, state.pityFates, state.pityCur, state.pityGuar) : null;
        const domains = Tools ? Tools.getTodayGenshinDomains() : null;
        const gItems = gCard.items || [];
        const gLast = state.genshinLast;
        inner = `
          <!-- Иллюстрированный 5★-баннер Лизы с артами и анимацией золотого метеора -->
          ${WishBanner
            ? WishBanner.renderBannerCard(gItems, state.genshinPulled, gLast)
            : `<div class="card card-teyvat"><button type="button" class="btn-accent" data-hub="genshin-pull">✦ Помолиться · 160</button></div>`}

          ${resin ? `
            <div class="card card-teyvat">
              <div class="card-head-row">
                <span class="label accent">Таймер смолы</span>
                <span class="mono-dim">${resin.current} / ${resin.max}</span>
              </div>
              <div class="resin-bar"><i style="width:${resin.pct}%"></i></div>
              <div class="resin-stats">
                <div><span>До 160:</span> <b>${esc(resin.to160)}</b></div>
                <div><span>До 200:</span> <b>${esc(resin.to200)}</b></div>
              </div>
              <div class="search-row">
                <input type="number" min="0" max="200" class="field subtle" data-bind="resinInput" placeholder="Сколько смолы сейчас?" value="${esc(state.resinInput)}">
                <button type="button" class="btn-go" data-hub="resin-save">Задать</button>
              </div>
              <div class="chip-row">
                ${[0, 40, 80, 120, 160].map((v) => `<button type="button" class="pill" data-hub="resin-quick" data-val="${v}">${v}</button>`).join('')}
              </div>
            </div>
          ` : ''}

          ${pity ? `
            <div class="card">
              <div class="card-head-row">
                <span class="label accent">Калькулятор круток</span>
                <span class="mono-dim">${pity.totalWishes} круток</span>
              </div>
              <div class="pity-inputs">
                <label class="pi-cell"><span>Примогемы</span><input type="number" min="0" class="field subtle" data-bind="pityPrimos" value="${esc(state.pityPrimos)}"></label>
                <label class="pi-cell"><span>Судьбы</span><input type="number" min="0" class="field subtle" data-bind="pityFates" value="${esc(state.pityFates)}"></label>
                <label class="pi-cell"><span>Открутка</span><input type="number" min="0" max="89" class="field subtle" data-bind="pityCur" value="${esc(state.pityCur)}"></label>
              </div>
              <button type="button" class="pill${state.pityGuar ? ' on' : ''}" data-hub="pity-guar" style="align-self:flex-start">
                ${state.pityGuar ? '✓ 100% гарант ивентовой 5★' : 'Сейчас 50/50 (нажми, если 100% гарант)'}
              </button>
              <div class="pity-summary">
                <div class="ps-verdict">${esc(pity.verdict)}</div>
                <div class="ps-nums">до софт-пити (74): <b>${pity.toSoft}</b> · до 90: <b>${pity.toHard}</b> · до 100%: <b>${pity.toGuar}</b></div>
              </div>
            </div>
          ` : ''}

          ${domains ? `
            <div class="card">
              <div class="card-head-row">
                <span class="label">Таланты сегодня</span>
                <span class="mono-dim">${esc(domains.dayName)}</span>
              </div>
              <div class="domain-list">
                ${domains.items.map((it) => `
                  <div class="dom-row"><span class="dom-reg">${esc(it.region)}</span><span class="dom-books">${esc(it.books)}</span></div>
                `).join('')}
              </div>
            </div>
          ` : ''}
        `;
      }

      return `
        <section class="${sectionCls()}">
          <div class="seg-tabs seg-2" style="--seg-idx:${segIdx}">
            <div class="seg-thumb" aria-hidden="true"></div>
            <button type="button" class="seg-tab${sub === 'french' ? ' active' : ''}" data-hub="set-tool-sub" data-sub="french">Переводчик</button>
            <button type="button" class="seg-tab${sub === 'genshin' ? ' active' : ''}" data-hub="set-tool-sub" data-sub="genshin">Геншин</button>
          </div>
          <div class="sub-pane${state.animateSub ? ' sub-enter' : ''}">${inner}</div>
        </section>
      `;
    }

    /* ---------------- Холст рисования (с поддержкой редактирования существующего рисунка) ---------------- */
    let editBaseImgObj = null;
    function mountSketchpad() {
      const cv = document.getElementById('sketch-canvas');
      if (!cv) return;
      const g = cv.getContext('2d');

      function redraw() {
        g.fillStyle = '#0e0e14';
        g.fillRect(0, 0, cv.width, cv.height);
        if (editBaseImgObj && editBaseImgObj.complete && editBaseImgObj.naturalWidth > 0) {
          g.drawImage(editBaseImgObj, 0, 0, cv.width, cv.height);
        }
        g.lineCap = 'round';
        g.lineJoin = 'round';
        for (const st of strokes) {
          if (!st.pts.length) continue;
          g.strokeStyle = st.color;
          g.lineWidth = st.w || 4;
          g.beginPath();
          g.moveTo(st.pts[0][0], st.pts[0][1]);
          for (let i = 1; i < st.pts.length; i++) g.lineTo(st.pts[i][0], st.pts[i][1]);
          if (st.pts.length === 1) g.lineTo(st.pts[0][0] + 0.5, st.pts[0][1] + 0.5);
          g.stroke();
        }
      }

      if (state.editingDoodleBase) {
        if (!editBaseImgObj || editBaseImgObj.src !== state.editingDoodleBase) {
          editBaseImgObj = new Image();
          editBaseImgObj.onload = redraw;
          editBaseImgObj.src = state.editingDoodleBase;
        }
      } else {
        editBaseImgObj = null;
      }
      redraw();

      let cur = null;
      const toXY = (e) => {
        const r = cv.getBoundingClientRect();
        return [(e.clientX - r.left) * (cv.width / r.width), (e.clientY - r.top) * (cv.height / r.height)];
      };
      cv.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        cv.setPointerCapture && cv.setPointerCapture(e.pointerId);
        cur = { color: state.doodleColor, w: 4.5, pts: [toXY(e)] };
        strokes.push(cur);
        redraw();
      });
      cv.addEventListener('pointermove', (e) => {
        if (!cur) return;
        cur.pts.push(toXY(e));
        redraw();
      });
      const end = () => { cur = null; };
      cv.addEventListener('pointerup', end);
      cv.addEventListener('pointercancel', end);
    }

    /* ---------------- Кнопка «Удержи, чтобы согреть» ---------------- */
    function mountHoldWarmth() {
      const btn = document.getElementById('hold-warmth-btn');
      if (!btn) return;
      const HOLD_MS = 1200;
      let raf = 0;
      let startTs = 0;
      let active = false;
      let firedBeats = [false, false, false];
      let ptX = window.innerWidth / 2;
      let ptY = window.innerHeight / 2;

      const cancel = () => {
        if (!active) return;
        active = false;
        cancelAnimationFrame(raf);
        btn.classList.remove('holding');
        btn.style.setProperty('--hold-p', '0');
      };

      const tick = (now) => {
        if (!active) return;
        const p = Math.min(1, (now - startTs) / HOLD_MS);
        btn.style.setProperty('--hold-p', p.toFixed(4));
        const thresholds = [0.22, 0.56, 0.85];
        for (let i = 0; i < thresholds.length; i++) {
          if (p >= thresholds[i] && !firedBeats[i]) {
            firedBeats[i] = true;
            haptic(i === 2 ? 'medium' : 'light');
            if (Scene && Scene.wave) Scene.wave(ptX, ptY, 'rose');
          }
        }
        if (p >= 1) {
          active = false;
          btn.classList.remove('holding');
          btn.style.setProperty('--hold-p', '0');
          state.hugs += 1;
          writeStore(ST_HUGS, state.hugs);
          state.gestureToast = 'Тёплая волна отправлена 🤍';
          if (Scene && Scene.burstHeart) Scene.burstHeart(ptX, ptY);
          if (Scene && Scene.meteor) Scene.meteor();
          haptic('success');
          render();
          setTimeout(() => { state.gestureToast = ''; if (state.tab === 'home') render(); }, 2500);
          sendEvent('gesture', { label: 'отправляет долгие тёплые объятия' });
          return;
        }
        raf = requestAnimationFrame(tick);
      };

      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        active = true;
        startTs = performance.now();
        firedBeats = [false, false, false];
        ptX = e.clientX || window.innerWidth / 2;
        ptY = e.clientY || window.innerHeight / 2;
        btn.classList.add('holding');
        haptic('light');
        if (Scene && Scene.wave) Scene.wave(ptX, ptY, 'rose');
        raf = requestAnimationFrame(tick);
      });
      btn.addEventListener('pointerup', cancel);
      btn.addEventListener('pointerleave', cancel);
      btn.addEventListener('pointercancel', cancel);
    }

    function switchTab(nextTab) {
      if (!TABS.includes(nextTab) || nextTab === state.tab) return;
      const prevIdx = TABS.indexOf(state.tab);
      const nextIdx = TABS.indexOf(nextTab);
      state.navDir = nextIdx > prevIdx ? 'right' : 'left';
      state.animateEntry = true;
      state.tab = nextTab;
      contentEl.scrollTop = 0;
      haptic('light');
      render();
    }

    /* ---------------- Постоянный фоновый аудиоплеер + Полный экран трека + Живой текст ---------------- */
    if (audioEl) audioEl.volume = state.volume;

    function setVolume(val) {
      const v = Math.max(0, Math.min(1, Number(val)));
      state.volume = Number.isFinite(v) ? v : 0.85;
      if (state.volume > 0.02) state.prevVolume = state.volume;
      if (audioEl) audioEl.volume = state.volume;
      writeStore(ST_VOL, Number(state.volume.toFixed(2)));
      // Синхронизируем ползунки и иконки звука без полной перерисовки
      document.querySelectorAll('.vol-slider').forEach((el) => { el.value = String(Math.round(state.volume * 100)); });
      document.querySelectorAll('.vol-pct').forEach((el) => { el.textContent = `${Math.round(state.volume * 100)}%`; });
      document.querySelectorAll('.vol-mute-ico').forEach((el) => { el.innerHTML = state.volume <= 0.01 ? ICO.mute : ICO.vol; });
    }

    function loadLyricsFor(item) {
      state.lyricsSynced = [];
      state.lyricsPlain = '';
      state.lyricsActiveIdx = -1;
      state.lyricsLoading = true;
      if (state.sheetOpen) renderTrackSheet();
      if (!Api || !Api.fetchLyrics || !item) { state.lyricsLoading = false; return; }
      const reqKey = `${item.artist || ''}|${item.title || ''}`;
      Api.fetchLyrics(item.artist, item.title, item.duration || 0).then((res) => {
        if (!state.nowPlaying || `${state.nowPlaying.artist || ''}|${state.nowPlaying.title || ''}` !== reqKey) return;
        state.lyricsLoading = false;
        state.lyricsSynced = (res && Array.isArray(res.synced)) ? res.synced : [];
        state.lyricsPlain = (res && typeof res.plain === 'string') ? res.plain : '';
        state.lyricsActiveIdx = -1;
        if (state.sheetOpen) renderTrackSheet();
      });
    }

    function syncActiveLyric(curSec) {
      if (!state.sheetOpen || !state.lyricsSynced.length || !trackSheetEl) return;
      let idx = -1;
      for (let i = 0; i < state.lyricsSynced.length; i++) {
        if (state.lyricsSynced[i].t <= curSec + 0.25) idx = i;
        else break;
      }
      if (idx === state.lyricsActiveIdx) return;
      state.lyricsActiveIdx = idx;
      const lines = trackSheetEl.querySelectorAll('.lyr-line');
      lines.forEach((el, i) => {
        el.classList.toggle('active', i === idx);
        el.classList.toggle('past', idx >= 0 && i < idx);
      });
      if (idx >= 0 && lines[idx]) {
        lines[idx].scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }

    function renderMiniPlayer() {
      if (!miniPlayerEl) return;
      const np = state.nowPlaying;
      if (!np) {
        miniPlayerEl.classList.remove('show');
        miniPlayerEl.setAttribute('aria-hidden', 'true');
        miniPlayerEl.innerHTML = '';
        rootEl.classList.remove('has-player');
        return;
      }
      const pct = state.audioDuration > 0 ? Math.min(100, (state.audioCurrent / state.audioDuration) * 100) : 0;
      const fmt = Tools ? Tools.formatTimeMMSS : (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
      const subTxt = state.audioLoading
        ? 'загрузка трека…'
        : `${np.artist || 'Музыка'}${state.audioDuration > 0 ? ` · ${fmt(state.audioCurrent)} / ${fmt(state.audioDuration)}` : ''}`;
      miniPlayerEl.innerHTML = `
        <div class="mp-bar" data-mp="seek"><i style="width:${pct.toFixed(1)}%"></i></div>
        <div class="mp-row">
          <button type="button" class="mp-open-area" data-mp="open-sheet" aria-label="Открыть плеер">
            <div class="mp-cover">${np.cover_url ? `<img src="${esc(np.cover_url)}" alt="">` : ICO.music}</div>
            <div class="mp-info">
              <div class="mp-title">${esc(np.title)}</div>
              <div class="mp-sub">${esc(subTxt)}</div>
            </div>
          </button>
          <button type="button" class="mp-btn dim${state.miniVolOpen ? ' on' : ''}" data-mp="toggle-vol" aria-label="Громкость"><span class="vol-mute-ico">${state.volume <= 0.01 ? ICO.mute : ICO.vol}</span></button>
          <button type="button" class="mp-btn" data-mp="toggle" aria-label="Пауза">${state.isPlaying ? ICO.pause : ICO.play}</button>
          <button type="button" class="mp-btn dim" data-mp="close" aria-label="Закрыть">✕</button>
        </div>
        ${state.miniVolOpen ? `
          <div class="mp-vol-row">
            <button type="button" class="vol-btn" data-mp="mute" aria-label="Без звука"><span class="vol-mute-ico">${state.volume <= 0.01 ? ICO.mute : ICO.vol}</span></button>
            <input type="range" class="vol-slider" min="0" max="100" value="${Math.round(state.volume * 100)}" data-vol="1" aria-label="Громкость">
            <span class="vol-pct mono-dim">${Math.round(state.volume * 100)}%</span>
          </div>
        ` : ''}
      `;
      miniPlayerEl.classList.add('show');
      miniPlayerEl.setAttribute('aria-hidden', 'false');
      rootEl.classList.add('has-player');
    }

    function renderTrackSheet() {
      if (!trackSheetEl) return;
      const np = state.nowPlaying;
      if (!state.sheetOpen || !np) {
        trackSheetEl.classList.remove('open');
        trackSheetEl.setAttribute('aria-hidden', 'true');
        return;
      }
      const fmt = Tools ? Tools.formatTimeMMSS : (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
      const dur = state.audioDuration || np.duration || 0;
      const cur = Math.min(dur || 9999, state.audioCurrent || 0);
      const savedTr = np.id ? state.tracks.find((x) => x.id === np.id) : state.tracks.find((x) => x.audio_url && x.audio_url === np.rawAudioUrl);
      const dlUrl = savedTr && Api && Api.trackDownloadUrl
        ? Api.trackDownloadUrl(savedTr.id)
        : (Api && Api.directDownloadUrl && np.rawAudioUrl ? Api.directDownloadUrl({ audio_url: np.rawAudioUrl, artist: np.artist, title: np.title }) : '');

      let lyricsHtml = '';
      if (state.lyricsLoading) {
        lyricsHtml = '<div class="lyr-empty">Ищу текст песни…</div>';
      } else if (state.lyricsSynced.length) {
        lyricsHtml = state.lyricsSynced.map((ln, i) => `
          <button type="button" class="lyr-line${i === state.lyricsActiveIdx ? ' active' : (state.lyricsActiveIdx >= 0 && i < state.lyricsActiveIdx ? ' past' : '')}" data-ts="seek-to" data-t="${ln.t}">
            ${esc(ln.text)}
          </button>
        `).join('');
      } else if (state.lyricsPlain) {
        lyricsHtml = `<div class="lyr-plain">${esc(state.lyricsPlain).replace(/\n/g, '<br>')}</div>`;
      } else {
        lyricsHtml = '<div class="lyr-empty">Текст для этого трека не найден.</div>';
      }

      trackSheetEl.innerHTML = `
        ${np.cover_url ? `<div class="ts-bg" style="background-image:url('${esc(np.cover_url)}')"></div>` : '<div class="ts-bg"></div>'}
        <div class="ts-inner">
          <div class="ts-top">
            <button type="button" class="ts-close" data-ts="close" aria-label="Свернуть">${ICO.down}</button>
            <span class="label">Сейчас играет</span>
            <span class="badge-sm${np.is_full ? ' full' : ''}">${np.is_full ? 'полная' : 'отрывок'}</span>
          </div>

          <div class="ts-scroll">
            <div class="ts-hero">
              <div class="ts-cover">${np.cover_url ? `<img src="${esc(np.cover_url)}" alt="">` : `<span class="ts-cover-ico">${ICO.music}</span>`}</div>
              <h2 class="ts-title">${esc(np.title)}</h2>
              <div class="ts-artist">${esc(np.artist || 'Музыка')}</div>
            </div>

            <div class="ts-scrubber">
              <input type="range" class="ts-range" id="ts-seek-range" min="0" max="${Math.max(1, Math.round(dur))}" value="${Math.round(cur)}" step="1" aria-label="Позиция трека">
              <div class="ts-times">
                <span id="ts-cur-time">${fmt(cur)}</span>
                <span id="ts-dur-time">${dur > 0 ? fmt(dur) : '--:--'}</span>
              </div>
            </div>

            <div class="ts-controls">
              <button type="button" class="ts-skip" data-ts="skip" data-delta="-10">−10с</button>
              <button type="button" class="ts-play" data-ts="toggle" aria-label="Играть / Пауза">${state.isPlaying ? ICO.pause : ICO.play}</button>
              <button type="button" class="ts-skip" data-ts="skip" data-delta="10">+10с</button>
            </div>

            <!-- Ползунок громкости -->
            <div class="ts-vol-box">
              <button type="button" class="vol-btn" data-ts="mute" aria-label="Звук"><span class="vol-mute-ico">${state.volume <= 0.01 ? ICO.mute : ICO.vol}</span></button>
              <input type="range" class="vol-slider" min="0" max="100" value="${Math.round(state.volume * 100)}" data-vol="1" aria-label="Громкость">
              <span class="vol-pct mono-dim">${Math.round(state.volume * 100)}%</span>
            </div>

            <!-- Прямые действия: скачать, отправить в Telegram, добавить в плейлист -->
            <div class="ts-actions">
              ${dlUrl ? `<a class="ts-act-btn" href="${esc(dlUrl)}" download><span class="btn-ico">${ICO.download}</span>Скачать</a>` : ''}
              <button type="button" class="ts-act-btn" data-ts="send-tg"><span class="btn-ico">${ICO.send}</span>В Telegram</button>
              ${savedTr
                ? `<span class="ts-act-btn saved"><span class="btn-ico">${ICO.check}</span>В плейлисте</span>`
                : `<button type="button" class="ts-act-btn accent" data-ts="save-playlist"><span class="btn-ico">${ICO.plus}</span>В плейлист</button>`}
            </div>
            ${state.musicToast ? `<div class="soft-toast">${esc(state.musicToast)}</div>` : ''}

            <!-- Живой текст песни -->
            <div class="ts-lyrics-card">
              <div class="card-head-row">
                <span class="label accent">Текст песни</span>
                <span class="hint-sm">${state.lyricsSynced.length ? 'синхронизирован · нажми на строку' : ''}</span>
              </div>
              <div class="lyr-list" id="ts-lyrics-list">${lyricsHtml}</div>
            </div>
          </div>
        </div>
      `;
      trackSheetEl.classList.add('open');
      trackSheetEl.setAttribute('aria-hidden', 'false');
    }

    function playAudioItem(item, openFull) {
      if (!audioEl || !item || !item.srcUrl) return;
      const same = state.nowPlaying && (
        (item.id && state.nowPlaying.id === item.id) ||
        (item.rawAudioUrl && state.nowPlaying.rawAudioUrl === item.rawAudioUrl) ||
        state.nowPlaying.srcUrl === item.srcUrl
      );
      if (same) {
        if (openFull) {
          state.sheetOpen = true;
          if (audioEl.paused) { audioEl.play().catch(() => {}); state.isPlaying = true; }
          renderMiniPlayer();
          renderTrackSheet();
          return;
        }
        if (audioEl.paused) { audioEl.play().catch(() => {}); state.isPlaying = true; }
        else { audioEl.pause(); state.isPlaying = false; }
        renderMiniPlayer();
        if (state.sheetOpen) renderTrackSheet();
        if (state.tab === 'music') render();
        return;
      }
      state.nowPlaying = { ...item, rawAudioUrl: item.rawAudioUrl || item.srcUrl, triedProxy: false };
      state.audioCurrent = 0;
      state.audioDuration = item.duration || 0;
      state.audioLoading = true;
      state.isPlaying = true;
      if (openFull) state.sheetOpen = true;
      audioEl.volume = state.volume;
      audioEl.src = item.srcUrl;
      audioEl.load();
      audioEl.play().then(() => {
        state.audioLoading = false;
        state.isPlaying = true;
        renderMiniPlayer();
        if (state.sheetOpen) renderTrackSheet();
        if (state.tab === 'music') render();
      }).catch(() => { /* обработается в error */ });
      loadLyricsFor(state.nowPlaying);
      renderMiniPlayer();
      if (state.sheetOpen) renderTrackSheet();
      if (state.tab === 'music') render();
    }

    if (audioEl) {
      audioEl.addEventListener('playing', () => {
        state.audioLoading = false;
        state.isPlaying = true;
        renderMiniPlayer();
        if (state.sheetOpen) {
          const pb = trackSheetEl && trackSheetEl.querySelector('.ts-play');
          if (pb) pb.innerHTML = ICO.pause;
        }
        if (state.tab === 'music') render();
      });
      audioEl.addEventListener('waiting', () => {
        state.audioLoading = true;
        renderMiniPlayer();
      });
      audioEl.addEventListener('timeupdate', () => {
        state.audioCurrent = audioEl.currentTime || 0;
        if (audioEl.duration && Number.isFinite(audioEl.duration)) state.audioDuration = audioEl.duration;
        const fmt = Tools ? Tools.formatTimeMMSS : (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
        const bar = miniPlayerEl && miniPlayerEl.querySelector('.mp-bar i');
        if (bar && state.audioDuration > 0) bar.style.width = `${Math.min(100, (state.audioCurrent / state.audioDuration) * 100).toFixed(1)}%`;
        const sub = miniPlayerEl && miniPlayerEl.querySelector('.mp-sub');
        if (sub && state.nowPlaying && !state.audioLoading && state.audioDuration > 0) {
          sub.textContent = `${state.nowPlaying.artist || 'Музыка'} · ${fmt(state.audioCurrent)} / ${fmt(state.audioDuration)}`;
        }
        const curBar = contentEl.querySelector('.track-item.active .track-prog i');
        if (curBar && state.audioDuration > 0) curBar.style.width = `${Math.min(100, (state.audioCurrent / state.audioDuration) * 100).toFixed(1)}%`;
        if (state.sheetOpen && trackSheetEl) {
          const rng = document.getElementById('ts-seek-range');
          const curEl = document.getElementById('ts-cur-time');
          const durEl = document.getElementById('ts-dur-time');
          if (rng && state.audioDuration > 0) {
            rng.max = String(Math.round(state.audioDuration));
            rng.value = String(Math.round(state.audioCurrent));
          }
          if (curEl) curEl.textContent = fmt(state.audioCurrent);
          if (durEl && state.audioDuration > 0) durEl.textContent = fmt(state.audioDuration);
          syncActiveLyric(state.audioCurrent);
        }
      });
      audioEl.addEventListener('ended', () => {
        state.isPlaying = false;
        state.audioLoading = false;
        renderMiniPlayer();
        if (state.sheetOpen) renderTrackSheet();
        if (state.tab === 'music') render();
      });
      audioEl.addEventListener('error', () => {
        const np = state.nowPlaying;
        if (np && !np.triedProxy && np.srcUrl && np.srcUrl.includes('/api/music/')) {
          np.triedProxy = true;
          const sep = np.srcUrl.includes('?') ? '&' : '?';
          const proxied = `${np.srcUrl}${sep}proxy=1`;
          np.srcUrl = proxied;
          state.audioLoading = true;
          audioEl.src = proxied;
          audioEl.load();
          audioEl.play().catch(() => {});
          renderMiniPlayer();
          return;
        }
        state.isPlaying = false;
        state.audioLoading = false;
        state.musicToast = 'Трек не удалось воспроизвести — попробуй отправить его в Telegram (✈)';
        renderMiniPlayer();
        if (state.sheetOpen) renderTrackSheet();
        if (state.tab === 'music') render();
      });
    }

    if (miniPlayerEl) {
      miniPlayerEl.addEventListener('input', (e) => {
        if (e.target && e.target.dataset && e.target.dataset.vol) {
          setVolume(Number(e.target.value) / 100);
        }
      });
      miniPlayerEl.addEventListener('click', (e) => {
        const b = e.target.closest('[data-mp]');
        if (!b || !audioEl) return;
        const act = b.dataset.mp;
        if (act === 'open-sheet') {
          state.sheetOpen = true;
          haptic('light');
          renderTrackSheet();
        } else if (act === 'toggle-vol') {
          state.miniVolOpen = !state.miniVolOpen;
          renderMiniPlayer();
        } else if (act === 'mute') {
          setVolume(state.volume > 0.01 ? 0 : (state.prevVolume || 0.8));
          haptic('light');
        } else if (act === 'seek' && state.audioDuration > 0) {
          const r = b.getBoundingClientRect();
          const frac = Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width)));
          audioEl.currentTime = frac * state.audioDuration;
        } else if (act === 'toggle') {
          if (audioEl.paused) { audioEl.play().catch(() => {}); state.isPlaying = true; }
          else { audioEl.pause(); state.isPlaying = false; }
          renderMiniPlayer();
          if (state.sheetOpen) renderTrackSheet();
          if (state.tab === 'music') render();
        } else if (act === 'close') {
          audioEl.pause();
          audioEl.removeAttribute('src');
          state.nowPlaying = null;
          state.sheetOpen = false;
          state.isPlaying = false;
          state.audioLoading = false;
          renderMiniPlayer();
          renderTrackSheet();
          if (state.tab === 'music') render();
        }
      });
    }

    if (trackSheetEl) {
      trackSheetEl.addEventListener('input', (e) => {
        if (!e.target) return;
        if (e.target.id === 'ts-seek-range' && audioEl) {
          audioEl.currentTime = Number(e.target.value) || 0;
        } else if (e.target.dataset && e.target.dataset.vol) {
          setVolume(Number(e.target.value) / 100);
        }
      });
      trackSheetEl.addEventListener('click', (e) => {
        const b = e.target.closest('[data-ts]');
        if (!b || !audioEl) return;
        const act = b.dataset.ts;
        const np = state.nowPlaying;
        if (act === 'close') {
          state.sheetOpen = false;
          haptic('light');
          renderTrackSheet();
        } else if (act === 'toggle') {
          if (audioEl.paused) { audioEl.play().catch(() => {}); state.isPlaying = true; }
          else { audioEl.pause(); state.isPlaying = false; }
          renderMiniPlayer();
          renderTrackSheet();
          if (state.tab === 'music') render();
        } else if (act === 'skip') {
          const delta = Number(b.dataset.delta) || 0;
          const dur = state.audioDuration || audioEl.duration || 0;
          audioEl.currentTime = Math.max(0, Math.min(dur || 9999, (audioEl.currentTime || 0) + delta));
          haptic('light');
        } else if (act === 'mute') {
          setVolume(state.volume > 0.01 ? 0 : (state.prevVolume || 0.8));
          haptic('light');
        } else if (act === 'seek-to') {
          const sec = parseFloat(b.dataset.t);
          if (Number.isFinite(sec)) {
            audioEl.currentTime = sec;
            if (audioEl.paused) { audioEl.play().catch(() => {}); state.isPlaying = true; }
            haptic('light');
          }
        } else if (act === 'send-tg' && np) {
          state.musicToast = 'Отправляю трек в Telegram…';
          haptic('light');
          renderTrackSheet();
          const p = np.id
            ? sendEvent('track_send_tg', { id: np.id })
            : sendEvent('track_send_direct_tg', { audio_url: np.rawAudioUrl, title: np.title, artist: np.artist });
          p.then((res) => {
            state.musicToast = res && res.ok ? 'Трек отправлен в чат с ботом ✓' : 'Не удалось отправить трек';
            renderTrackSheet();
            setTimeout(() => { state.musicToast = ''; if (state.sheetOpen) renderTrackSheet(); }, 2400);
          });
        } else if (act === 'save-playlist' && np) {
          spark(e, 'gold', 1.0);
          haptic('success');
          state.musicToast = `Добавлено в плейлист: ${np.title}`;
          renderTrackSheet();
          sendEvent('track_add', {
            title: np.title, artist: np.artist, cover_url: np.cover_url,
            source: np.source || 'vk', audio_url: np.rawAudioUrl,
            duration: Math.round(state.audioDuration || np.duration || 0),
            is_full: Boolean(np.is_full),
          }).then(() => {
            renderTrackSheet();
            setTimeout(() => { state.musicToast = ''; if (state.sheetOpen) renderTrackSheet(); }, 2200);
          });
        }
      });
    }

    /* ---------------- Живой выбор темы (8 палитр в реальном времени) ---------------- */
    function renderThemeSheet() {
      if (!themeSheetEl || !Themes) return;
      if (!state.themeSheetOpen) {
        themeSheetEl.classList.remove('open');
        themeSheetEl.setAttribute('aria-hidden', 'true');
        return;
      }
      const cur = Themes.getActive();
      themeSheetEl.innerHTML = `
        <div class="thm-backdrop" data-thm="close"></div>
        <div class="thm-panel">
          <div class="card-head-row">
            <span class="label accent">Тема оформления</span>
            <button type="button" class="icon-btn" data-thm="close" aria-label="Закрыть">✕</button>
          </div>
          <p class="muted-p">Меняется мгновенно в реальном времени вместе с небом.</p>
          <div class="thm-grid">
            ${Themes.THEMES.map((t) => `
              <button type="button" class="thm-card${cur.id === t.id ? ' on' : ''}" data-thm="pick" data-id="${esc(t.id)}">
                <div class="thm-swatches">
                  <i style="background:${t.swatches[0]}"></i>
                  <i style="background:${t.swatches[1]}"></i>
                  <i style="background:${t.swatches[2]}"></i>
                </div>
                <div class="thm-name">${esc(t.name)}</div>
                <div class="thm-desc">${esc(t.desc)}</div>
              </button>
            `).join('')}
          </div>
        </div>
      `;
      themeSheetEl.classList.add('open');
      themeSheetEl.setAttribute('aria-hidden', 'false');
    }

    if (themeBtn) {
      themeBtn.addEventListener('click', () => {
        state.themeSheetOpen = !state.themeSheetOpen;
        haptic('light');
        renderThemeSheet();
      });
    }
    if (themeSheetEl) {
      themeSheetEl.addEventListener('click', (e) => {
        const b = e.target.closest('[data-thm]');
        if (!b) return;
        if (b.dataset.thm === 'close') {
          state.themeSheetOpen = false;
          renderThemeSheet();
        } else if (b.dataset.thm === 'pick' && Themes) {
          Themes.applyTheme(b.dataset.id, true);
          spark(e, 'gold', 0.9);
          haptic('soft');
          renderThemeSheet();
        }
      });
    }

    function render() {
      const idx = Math.max(0, TABS.indexOf(state.tab));
      navEl.style.setProperty('--tab-idx', String(idx));
      Array.from(navEl.querySelectorAll('[data-tab]')).forEach((b) => {
        b.classList.toggle('active', b.dataset.tab === state.tab);
      });
      if (state.tab === 'home') { contentEl.innerHTML = renderHome(); mountHoldWarmth(); }
      else if (state.tab === 'music') contentEl.innerHTML = renderMusicTab();
      else if (state.tab === 'tools') contentEl.innerHTML = renderToolsTab();
      else if (state.tab === 'plans') contentEl.innerHTML = renderPlansTab();
      else { contentEl.innerHTML = renderTogetherTab(); mountSketchpad(); }
      renderMiniPlayer();
      renderThemeSheet();
      state.genshinFlash = false;
      state.animateEntry = false;
      state.animateSub = false;
      state.navDir = 'none';
    }

    /* ---------------- Иконки в нижней навигации ---------------- */
    const navMap = { home: ICO.home, music: ICO.music, tools: ICO.tools, plans: ICO.plans, together: ICO.together };
    Array.from(navEl.querySelectorAll('[data-tab]')).forEach((b) => {
      const ico = b.querySelector('.nt-ico');
      if (ico && navMap[b.dataset.tab]) ico.innerHTML = navMap[b.dataset.tab];
    });

    /* ---------------- События ---------------- */
    navEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-tab]');
      if (!btn) return;
      switchTab(btn.dataset.tab);
    });

    // Мягкий световой блик на карточках под касанием/курсором
    contentEl.addEventListener('pointermove', (e) => {
      const card = e.target.closest('.card');
      if (!card) return;
      const r = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${(e.clientX - r.left).toFixed(0)}px`);
      card.style.setProperty('--my', `${(e.clientY - r.top).toFixed(0)}px`);
    });

    // Пасхалка: двойной тап по пустому пространству запускает падающую звезду и сердце из искр
    let lastSkyTap = 0;
    contentEl.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button, input, a, canvas, label, .fortune-card, .pair-person')) return;
      const now = performance.now();
      if (now - lastSkyTap < 320) {
        lastSkyTap = 0;
        if (Scene && Scene.burstHeart) Scene.burstHeart(e.clientX, e.clientY);
        if (Scene && Scene.meteor) Scene.meteor(e.clientX + 90, Math.max(40, e.clientY - 120));
        haptic('soft');
      } else {
        lastSkyTap = now;
      }
    });

    if (recapPill) recapPill.addEventListener('click', () => { if (Scene && Scene.openRecap) Scene.openRecap(0); });
    if (brandBtn) {
      brandBtn.addEventListener('click', () => {
        if (Gate) {
          Gate.runSplash(CFG, {
            startDate: state.startDate,
            avatars: {
              kirill: state.localAvatars.kirill || state.avatars.kirill,
              liza: state.localAvatars.liza || state.avatars.liza,
            },
            durationMs: 3600,
          });
        }
      });
    }

    contentEl.addEventListener('input', (e) => {
      const key = e.target.dataset && e.target.dataset.bind;
      if (key && key in state) {
        state[key] = e.target.value;
        if (key === 'pityPrimos' || key === 'pityFates' || key === 'pityCur') {
          writeStore(ST_PITY, { primos: state.pityPrimos, fates: state.pityFates, pity: state.pityCur, guaranteed: state.pityGuar });
          if (Tools) {
            const p = Tools.calcPity(state.pityPrimos, state.pityFates, state.pityCur, state.pityGuar);
            const vEl = contentEl.querySelector('.ps-verdict');
            const nEl = contentEl.querySelector('.ps-nums');
            if (vEl) vEl.textContent = p.verdict;
            if (nEl) nEl.innerHTML = `до софт-пити (74): <b>${p.toSoft}</b> · до 90: <b>${p.toHard}</b> · до 100%: <b>${p.toGuar}</b>`;
          }
        }
      }
    });

    // Загрузка аватарок из галереи + переключение языков в <select>
    contentEl.addEventListener('change', (e) => {
      const bindKey = e.target.dataset && e.target.dataset.bind;
      if (bindKey && bindKey in state) {
        state[bindKey] = e.target.value;
        if (bindKey === 'trSrc' || bindKey === 'trDst') { state.trResult = null; render(); }
        return;
      }
      const role = e.target.dataset && e.target.dataset.avatarRole;
      if (!role || !e.target.files || !e.target.files[0]) return;
      fileToAvatarDataUrl(e.target.files[0]).then((dataUrl) => {
        state.localAvatars[role] = dataUrl;
        haptic('success');
        render();
        sendEvent('avatar_upload', { role, image: dataUrl });
      }).catch(() => {});
    });

    contentEl.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      const b = e.target.dataset && e.target.dataset.bind;
      if (b === 'wishDraft') { const btn = contentEl.querySelector('[data-hub="send-wish"]'); if (btn) btn.click(); }
      if (b === 'dailyDraft') { const btn = contentEl.querySelector('[data-hub="send-daily"]'); if (btn) btn.click(); }
      if (b === 'musicQuery') { const btn = contentEl.querySelector('[data-hub="music-search"]'); if (btn) btn.click(); }
      if (b === 'trDraft') { const btn = contentEl.querySelector('[data-hub="tr-go"]'); if (btn) btn.click(); }
      if (b === 'aiDraft') { const btn = contentEl.querySelector('[data-hub="ai-send"]'); if (btn) btn.click(); }
    });

    contentEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-hub]');
      if (!btn) return;
      const act = btn.dataset.hub;

      if (act === 'open-recap') {
        if (Scene && Scene.wave) Scene.wave(e.clientX, e.clientY, 'gold');
        if (Scene && Scene.openRecap) Scene.openRecap(0);
      } else if (act === 'goto-tab') {
        switchTab(btn.dataset.tab || 'home');
      } else if (act === 'cycle-counter') {
        const modes = Gate && Gate.calcCounterModes ? Gate.calcCounterModes(state.startDate) : [];
        if (!modes.length) return;
        state.counterMode = (state.counterMode + 1) % modes.length;
        state.counterAnim = true;
        spark(e, 'gold', 0.65);
        haptic('light');
        render();
        setTimeout(() => { state.counterAnim = false; }, 340);
      } else if (act === 'poke-partner') {
        const pokes = CFG.pokes && CFG.pokes.length ? CFG.pokes : [{ toast: 'Тук-тук!', send: 'стучится: тук-тук!' }];
        const p = pokes[state.pokeIdx % pokes.length];
        state.pokeIdx = (state.pokeIdx + 1) % pokes.length;
        state.pokeBubble = p.toast;
        state.pokeAnim = true;
        const r = btn.getBoundingClientRect();
        const px = r.left + r.width / 2;
        const py = r.top + r.height / 2;
        if (Scene && Scene.burst) Scene.burst(px, py, 'rose', 1.05);
        if (Scene && Scene.wave) Scene.wave(px, py, 'rose');
        haptic('medium');
        render();
        setTimeout(() => { state.pokeAnim = false; }, 440);
        setTimeout(() => {
          if (state.pokeBubble === p.toast) { state.pokeBubble = ''; if (state.tab === 'home') render(); }
        }, 2100);
        sendEvent('gesture', { label: p.send });
      } else if (act === 'next-fortune') {
        e.stopPropagation();
        if (!fortunesList.length) return;
        const cardEl = document.getElementById('fortune-card');
        state.fortuneFlipped = false;
        if (cardEl) cardEl.classList.remove('flipped');
        haptic('light');
        setTimeout(() => {
          state.fortuneIdx = Cards ? Cards.nextNonRepeating(state.fortuneIdx, fortunesList.length) : ((state.fortuneIdx + 1) % fortunesList.length);
          const next = fortunesList[state.fortuneIdx];
          const tagEl = document.getElementById('fortune-tag');
          const quoteEl = document.getElementById('fortune-quote');
          if (tagEl && next) tagEl.textContent = next.tag;
          if (quoteEl && next) quoteEl.textContent = next.text;
          state.fortuneFlipped = true;
          if (cardEl) cardEl.classList.add('flipped');
          if (Scene && Scene.burst) Scene.burst(window.innerWidth / 2, window.innerHeight * 0.45, 'gold', 0.95);
          if (Scene && Scene.meteor) Scene.meteor();
          haptic('soft');
        }, 320);
      } else if (act === 'flip-fortune') {
        const cardEl = document.getElementById('fortune-card');
        state.fortuneFlipped = !state.fortuneFlipped;
        if (cardEl) cardEl.classList.toggle('flipped', state.fortuneFlipped);
        else render();
        if (state.fortuneFlipped) {
          spark(e, 'gold', 1.0);
          if (Scene && Scene.wave) Scene.wave(e.clientX, e.clientY, 'gold');
          if (Scene && Scene.meteor) Scene.meteor();
          haptic('medium');
        } else {
          haptic('light');
        }
      } else if (act === 'coin-mode') {
        state.coinMode = btn.dataset.mode === 'yesno' ? 'yesno' : 'who';
        state.coinResult = '';
        state.coinSpinning = false;
        state.coinPrevDeg = 0;
        state.coinDeg = 0;
        haptic('light');
        render();
      } else if (act === 'flip-coin') {
        if (state.coinSpinning) return;
        const pickBack = Math.random() < 0.5;
        state.coinPrevDeg = state.coinDeg;
        const baseTurns = Math.floor(state.coinDeg / 360) * 360 + 1080;
        state.coinDeg = baseTurns + (pickBack ? 180 : 0);
        state.coinSpinning = true;
        state.coinResult = '';
        spark(e, 'gold', 0.85);
        haptic('medium');
        render();
        setTimeout(() => {
          state.coinSpinning = false;
          state.coinPrevDeg = state.coinDeg;
          if (state.coinMode === 'who') {
            state.coinResult = pickBack ? `Выбирает ${CFG.names.liza || 'Лиза'}` : `Выбирает ${CFG.names.kirill || 'Кирилл'}`;
          } else {
            state.coinResult = pickBack ? 'Скорее нет — попробуем иначе' : 'Точно да';
          }
          if (Scene && Scene.burst) Scene.burst(window.innerWidth / 2, window.innerHeight * 0.5, 'gold', 1.15);
          if (Scene && Scene.wave) Scene.wave(window.innerWidth / 2, window.innerHeight * 0.5, 'gold');
          haptic('success');
          if (state.tab === 'home') render();
        }, 860);
      } else if (act === 'pick-mood') {
        const m = (CFG.moods || []).find((x) => x.id === btn.dataset.id);
        if (!m) return;
        const note = (state.statusNoteDraft || '').trim();
        state.statuses[state.role] = { role: state.role, mood_id: m.id, mood_label: m.label, note, updated_at: '' };
        state.statusNoteDraft = '';
        spark(e, 'rose', 0.85);
        haptic('soft');
        render();
        sendEvent('mood', { id: m.id, label: m.label, note }, { queueIfOffline: true });
      } else if (act === 'toggle-note-edit') {
        state.noteEditOpen = !state.noteEditOpen;
        state.noteDraft = state.adminNote || '';
        render();
      } else if (act === 'save-note') {
        const txt = (state.noteDraft || '').trim();
        state.adminNote = txt;
        state.noteEditOpen = false;
        haptic('success');
        render();
        sendEvent('note_update', { text: txt });
      } else if (act === 'send-daily') {
        const ans = (state.dailyDraft || '').trim();
        if (!ans) return;
        state.daily = { ...state.daily, day_key: dk, my_answer: ans };
        writeStore(ST_DAILY, state.daily);
        state.dailyDraft = '';
        spark(e, 'gold', 1.0);
        haptic('success');
        render();
        sendEvent('question_answer', { day_key: dk, question: todayQuestion, answer: ans }, { queueIfOffline: true });
      } else if (act === 'gesture') {
        const label = btn.dataset.label || 'Обнять';
        state.hugs += 1;
        writeStore(ST_HUGS, state.hugs);
        state.gestureToast = `${label} — отправлено`;
        spark(e, 'rose', 1.15);
        haptic('medium');
        render();
        setTimeout(() => { state.gestureToast = ''; if (state.tab === 'home') render(); }, 2200);
        sendEvent('gesture', { label });
      } else if (act === 'set-sub') {
        if (state.planSub === btn.dataset.sub) return;
        state.planSub = btn.dataset.sub;
        state.animateSub = true;
        haptic('light');
        render();
      } else if (act === 'send-wish') {
        const text = (state.wishDraft || '').trim();
        if (!text) return;
        state.wishSent = true;
        state.wishDraft = '';
        state.wishes = [{ text, status: 'new', admin_reply: '' }].concat(state.wishes).slice(0, 20);
        writeStore(ST_WISHES, state.wishes);
        spark(e, 'gold', 1.3);
        haptic('success');
        render();
        sendEvent('wish', { text }, { queueIfOffline: true });
      } else if (act === 'reset-wish') {
        state.wishSent = false;
        render();
      } else if (act === 'mark-wish-done') {
        const wid = Number(btn.dataset.id);
        const w = state.wishes.find((x) => Number(x.id) === wid);
        if (w) w.status = 'done';
        haptic('success');
        render();
        sendEvent('wish_done', { id: wid });
      } else if (act === 'toggle-coupon') {
        const id = btn.dataset.id;
        const c = state.coupons.find((x) => String(x.id) === String(id));
        if (!c || c.status === 'done') return;
        c.status = (state.role === 'kirill' && c.status === 'active') ? 'done' : (c.status === 'active' ? 'available' : 'active');
        writeStore(ST_COUPONS, state.coupons);
        spark(e, 'gold', 0.9);
        haptic('success');
        render();
        sendEvent('coupon', { id }, { queueIfOffline: true });
      } else if (act === 'date-filter') {
        state.dateFilter = btn.dataset.cat || 'all';
        state.pickedDate = null;
        haptic('light');
        render();
      } else if (act === 'pick-random') {
        const pool = state.dates.filter((d) => d.status !== 'done' && (state.dateFilter === 'all' || (d.category || 'any') === state.dateFilter));
        if (!pool.length) return;
        const filtered = pool.length > 1 && state.pickedDate ? pool.filter((x) => x.id !== state.pickedDate.id) : pool;
        state.pickedDate = filtered[Math.floor(Math.random() * filtered.length)];
        state.picking = true;
        spark(e, 'gold', 1.0);
        haptic('medium');
        render();
        setTimeout(() => { state.picking = false; }, 350);
      } else if (act === 'confirm-picked' && state.pickedDate) {
        const title = state.pickedDate.title;
        state.pickedDate = null;
        spark(e, 'rose', 1.25);
        haptic('success');
        render();
        sendEvent('decision', { title });
      } else if (act === 'toggle-date-form') {
        state.dateFormOpen = !state.dateFormOpen;
        render();
      } else if (act === 'save-date') {
        const title = (state.dateDraftTitle || '').trim();
        if (!title) return;
        const desc = (state.dateDraftDesc || '').trim();
        state.dates = [{ id: Date.now(), title, desc, category: state.dateFilter === 'all' ? 'any' : state.dateFilter, status: 'want' }].concat(state.dates);
        writeStore(ST_DATES, state.dates);
        state.dateDraftTitle = ''; state.dateDraftDesc = ''; state.dateFormOpen = false;
        haptic('success');
        render();
        sendEvent('date_add', { title, desc, category: state.dateFilter === 'all' ? 'any' : state.dateFilter }, { queueIfOffline: true });
      } else if (act === 'toggle-date') {
        const id = Number(btn.dataset.id);
        const d = state.dates.find((x) => Number(x.id) === id);
        if (!d || d.status === 'done') return;
        d.status = d.status === 'want' ? 'idea' : 'want';
        writeStore(ST_DATES, state.dates);
        haptic('light');
        render();
        sendEvent('date_toggle', { id }, { queueIfOffline: true });
      } else if (act === 'sketch-color') {
        state.doodleColor = btn.dataset.color || '#f3efe8';
        render();
      } else if (act === 'sketch-undo') {
        strokes.pop();
        render();
      } else if (act === 'sketch-clear') {
        strokes = [];
        state.editingDoodleBase = '';
        editBaseImgObj = null;
        render();
      } else if (act === 'doodle-edit') {
        const did = Number(btn.dataset.id);
        const found = state.doodles.find((x) => Number(x.id) === did);
        if (!found) return;
        state.editingDoodleId = did;
        state.editingDoodleBase = found.image_data || '';
        state.doodleCaption = found.caption || '';
        strokes = [];
        haptic('light');
        render();
        contentEl.scrollTo({ top: 0, behavior: 'smooth' });
      } else if (act === 'doodle-cancel-edit') {
        state.editingDoodleId = null;
        state.editingDoodleBase = '';
        editBaseImgObj = null;
        state.doodleCaption = '';
        strokes = [];
        render();
      } else if (act === 'doodle-delete') {
        const did = Number(btn.dataset.id);
        if (state.editingDoodleId === did) {
          state.editingDoodleId = null;
          state.editingDoodleBase = '';
          editBaseImgObj = null;
          state.doodleCaption = '';
        }
        state.doodles = state.doodles.filter((x) => Number(x.id) !== did);
        writeStore(ST_DOODLES, state.doodles);
        haptic('light');
        render();
        sendEvent('doodle_delete', { id: did });
      } else if (act === 'sketch-save') {
        const cv = document.getElementById('sketch-canvas');
        if (!cv || (!strokes.length && !state.editingDoodleId)) return;
        const img = cv.toDataURL('image/png');
        const cap = (state.doodleCaption || '').trim();
        if (state.editingDoodleId) {
          const eid = state.editingDoodleId;
          state.doodles = state.doodles.map((x) => (Number(x.id) === eid ? { ...x, image_data: img, caption: cap } : x));
          writeStore(ST_DOODLES, state.doodles);
          state.editingDoodleId = null;
          state.editingDoodleBase = '';
          editBaseImgObj = null;
          strokes = [];
          state.doodleCaption = '';
          spark(e, 'gold', 1.1);
          haptic('success');
          render();
          sendEvent('doodle_update', { id: eid, image: img, caption: cap });
          return;
        }
        state.doodles = [{ id: Date.now(), author: myName(), caption: cap, image_data: img }].concat(state.doodles).slice(0, 6);
        writeStore(ST_DOODLES, state.doodles);
        strokes = [];
        state.doodleCaption = '';
        spark(e, 'gold', 1.2);
        haptic('success');
        render();
        sendEvent('doodle', { image: img, caption: cap });
      } else if (act === 'toggle-mem-form') {
        state.memFormOpen = !state.memFormOpen;
        render();
      } else if (act === 'save-mem') {
        const title = (state.memDraftTitle || '').trim();
        if (!title) return;
        const text = (state.memDraftText || '').trim();
        const dateLabel = (state.memDraftDate || '2027').trim();
        state.memories = [{ id: Date.now(), date_label: dateLabel, title, text }].concat(state.memories);
        writeStore(ST_MEMORIES, state.memories);
        state.memDraftTitle = ''; state.memDraftText = ''; state.memFormOpen = false;
        haptic('success');
        render();
        sendEvent('memory_add', { title, text, date_label: dateLabel }, { queueIfOffline: true });
      } else if (act === 'next-comfort') {
        const n = (comfortCard.items || []).length;
        state.comfortIdx = Cards ? Cards.nextNonRepeating(state.comfortIdx, n) : ((state.comfortIdx + 1) % Math.max(1, n));
        haptic('soft');
        render();
      } else if (act === 'next-french') {
        const n = (frCard.items || []).length;
        state.frenchIdx = n ? (state.frenchIdx + 1) % n : 0;
        haptic('light');
        render();
      } else if (act === 'fav-french') {
        const fi = state.frenchIdx;
        const item = (frCard.items || [])[fi];
        if (!item) return;
        const has = state.frenchFavs.includes(fi);
        state.frenchFavs = has ? state.frenchFavs.filter((x) => x !== fi) : state.frenchFavs.concat(fi);
        writeStore(ST_FRENCH, state.frenchFavs);
        spark(e, 'rose', has ? 0.5 : 1.0);
        haptic(has ? 'light' : 'success');
        render();
        sendEvent('french_fav', { idx: fi, fr: item.fr, ru: item.ru });
      } else if (act === 'genshin-inspect') {
        const gid = btn.dataset.id;
        const found = (gCard.items || []).find((it) => it.id === gid);
        if (!found) return;
        state.genshinLast = found;
        haptic('light');
        render();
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
        render();
        sendEvent('genshin_pull', { id: pick.id, name: pick.name });
        if (WishBanner && WishBanner.playWishOverlay) {
          WishBanner.playWishOverlay(pick, {
            onHaptic: haptic,
            onBurst: () => { if (Scene && Scene.burst) Scene.burst(window.innerWidth / 2, window.innerHeight * 0.42, 'gold', 1.8); },
            onAgain: () => { const b = contentEl.querySelector('[data-hub="genshin-pull"]'); if (b) b.click(); },
          });
        } else {
          spark(e, 'gold', 1.6);
          haptic('success');
        }
      } else if (act === 'music-src') {
        state.musicSrc = btn.dataset.src || 'all';
        haptic('light');
        render();
      } else if (act === 'toggle-url-form') {
        state.musicUrlFormOpen = !state.musicUrlFormOpen;
        render();
      } else if (act === 'music-search') {
        const q = (state.musicQuery || '').trim();
        if (!q || !Api || !Api.searchMusic) return;
        state.musicSearching = true;
        state.musicToast = '';
        render();
        Api.searchMusic(q, state.musicSrc).then((res) => {
          state.musicSearching = false;
          state.musicResults = (res && res.ok && Array.isArray(res.items)) ? res.items : [];
          if (!state.musicResults.length) state.musicToast = 'Ничего не нашлось — попробуй другой запрос';
          if (state.tab === 'music') render();
        });
      } else if (act === 'music-vk-recs') {
        if (!Api || !Api.getMusicRecs) return;
        state.musicSearching = true;
        state.musicToast = '';
        haptic('light');
        render();
        Api.getMusicRecs('', state.musicQuery).then((res) => {
          state.musicSearching = false;
          state.musicResults = (res && res.ok && Array.isArray(res.items)) ? res.items : [];
          if (!state.musicResults.length) state.musicToast = 'Рекомендации пока пусты';
          if (state.tab === 'music') render();
        });
      } else if (act === 'music-preview' || act === 'music-open-res') {
        const item = state.musicResults[Number(btn.dataset.idx)];
        if (!item) return;
        let srcUrl = item.audio_url;
        if (srcUrl && srcUrl.startsWith('vk://') && Api && Api.vkPreviewUrl) {
          srcUrl = Api.vkPreviewUrl(srcUrl.slice(5));
        }
        playAudioItem({
          title: item.title, artist: item.artist, cover_url: item.cover_url,
          srcUrl, rawAudioUrl: item.audio_url, duration: item.duration || 0,
          is_full: Boolean(item.is_full), source: item.source || 'vk',
        }, act === 'music-open-res');
      } else if (act === 'music-send-direct') {
        const item = state.musicResults[Number(btn.dataset.idx)];
        if (!item) return;
        state.musicToast = `Отправляю «${item.title}» в Telegram…`;
        haptic('light');
        render();
        sendEvent('track_send_direct_tg', { audio_url: item.audio_url, title: item.title, artist: item.artist }).then((res) => {
          state.musicToast = res && res.ok ? `Отправлено в чат с ботом ✓` : 'Не удалось отправить трек';
          if (state.tab === 'music') render();
          setTimeout(() => { state.musicToast = ''; if (state.tab === 'music') render(); }, 2500);
        });
      } else if (act === 'music-add-res') {
        const item = state.musicResults[Number(btn.dataset.idx)];
        if (!item) return;
        spark(e, 'gold', 1.0);
        haptic('success');
        state.musicToast = `Добавлено: ${item.title}`;
        render();
        sendEvent('track_add', item).then(() => {
          setTimeout(() => { state.musicToast = ''; if (state.tab === 'music') render(); }, 2200);
        });
      } else if (act === 'music-add-url') {
        const url = (state.musicUrlDraft || '').trim();
        if (!url.startsWith('http')) return;
        const payload = {
          audio_url: url,
          title: (state.musicTitleDraft || '').trim(),
          artist: (state.musicArtistDraft || '').trim(),
          source: 'url',
          is_full: true,
        };
        state.musicUrlDraft = ''; state.musicTitleDraft = ''; state.musicArtistDraft = '';
        state.musicUrlFormOpen = false;
        haptic('success');
        render();
        sendEvent('track_add', payload);
      } else if (act === 'track-play' || act === 'track-open') {
        const tid = Number(btn.dataset.id);
        const tr = state.tracks.find((x) => x.id === tid);
        if (!tr) return;
        const srcUrl = Api && Api.trackStreamUrl ? Api.trackStreamUrl(tr.id) : tr.audio_url;
        playAudioItem({
          id: tr.id, title: tr.title, artist: tr.artist, cover_url: tr.cover_url,
          srcUrl, rawAudioUrl: tr.audio_url, duration: tr.duration || 0,
          is_full: Boolean(tr.is_full), source: tr.source || 'vk',
        }, act === 'track-open');
      } else if (act === 'track-send-tg') {
        const tid = Number(btn.dataset.id);
        state.musicToast = 'Отправляю трек в Telegram…';
        haptic('light');
        render();
        sendEvent('track_send_tg', { id: tid }).then((res) => {
          state.musicToast = res && res.ok ? 'Трек отправлен в чат с ботом ✓' : 'Не удалось отправить трек';
          if (state.tab === 'music') render();
          setTimeout(() => { state.musicToast = ''; if (state.tab === 'music') render(); }, 2500);
        });
      } else if (act === 'track-delete') {
        const tid = Number(btn.dataset.id);
        state.tracks = state.tracks.filter((x) => x.id !== tid);
        haptic('light');
        render();
        sendEvent('track_delete', { id: tid });
      } else if (act === 'set-tool-sub') {
        if (state.toolSub === btn.dataset.sub) return;
        state.toolSub = btn.dataset.sub;
        state.animateSub = true;
        haptic('light');
        render();
      } else if (act === 'tr-swap') {
        const prevSrc = state.trSrc;
        const prevDst = state.trDst;
        state.trSrc = prevDst;
        state.trDst = prevSrc === 'auto' ? (prevDst === 'ru' ? 'fr' : 'ru') : prevSrc;
        if (state.trResult && state.trResult.translated) {
          state.trDraft = state.trResult.translated;
        }
        state.trResult = null;
        haptic('light');
        render();
      } else if (act === 'tr-dst') {
        state.trDst = btn.dataset.lang || 'fr';
        haptic('light');
        render();
      } else if (act === 'tr-go') {
        const txt = (state.trDraft || '').trim();
        if (!txt || !Api || !Api.translate) return;
        state.trBusy = true;
        state.trCopied = false;
        render();
        Api.translate(txt, state.trSrc, state.trDst).then((res) => {
          state.trBusy = false;
          state.trResult = res && res.ok ? res : { translated: 'Нет связи с переводчиком', alternatives: [] };
          haptic('soft');
          if (state.tab === 'tools') render();
        });
      } else if (act === 'tr-speak') {
        if (!state.trResult || !state.trResult.translated) return;
        try {
          if (window.speechSynthesis) {
            window.speechSynthesis.cancel();
            const u = new SpeechSynthesisUtterance(state.trResult.translated);
            u.lang = state.trDst || 'fr';
            window.speechSynthesis.speak(u);
            haptic('light');
          }
        } catch (err) { /* noop */ }
      } else if (act === 'tr-copy') {
        if (!state.trResult || !state.trResult.translated) return;
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(state.trResult.translated);
          }
        } catch (err) { /* noop */ }
        state.trCopied = true;
        haptic('success');
        render();
        setTimeout(() => { state.trCopied = false; if (state.tab === 'tools') render(); }, 1800);
      } else if (act === 'resin-save') {
        const v = Math.max(0, Math.min(200, Math.floor(Number(state.resinInput) || 0)));
        state.resinVal = v;
        state.resinAt = Date.now();
        state.resinInput = String(v);
        writeStore(ST_RESIN, { val: v, at: state.resinAt });
        haptic('soft');
        render();
      } else if (act === 'resin-quick') {
        const v = Number(btn.dataset.val) || 0;
        state.resinVal = v;
        state.resinAt = Date.now();
        state.resinInput = String(v);
        writeStore(ST_RESIN, { val: v, at: state.resinAt });
        haptic('light');
        render();
      } else if (act === 'pity-guar') {
        state.pityGuar = !state.pityGuar;
        writeStore(ST_PITY, { primos: state.pityPrimos, fates: state.pityFates, pity: state.pityCur, guaranteed: state.pityGuar });
        haptic('light');
        render();
      }
    });

    render();

    if (params.get('pause') === '1' && params.get('wish')) {
      const wList = (gCard && gCard.items) || [];
      const demoItem = wList.find((x) => x.id === params.get('wish')) || wList[0];
      if (demoItem) {
        state.genshinPulled = [demoItem.id, 'fontaine', 'resin'].filter((v, i, a) => a.indexOf(v) === i);
        state.genshinLast = demoItem;
        render();
        if (params.get('wishoverlay') === '1' && window.LoveWishBanner) {
          window.LoveWishBanner.playWishOverlay(demoItem, {});
          const wo = document.getElementById('wish-overlay');
          if (wo) { wo.classList.remove('phase-meteor'); wo.classList.add('phase-reveal'); }
        }
      }
    }

    if (Api && params.get('pause') !== '1') {
      Api.fetchState(dk).then((st) => { if (st) applyServerState(st); });
      const tg = window.Telegram && window.Telegram.WebApp;
      Api.sendEvent('visit', { source: tg && tg.initData ? 'telegram' : 'web' });
    }
  }

  function applyState(st) { if (activeApplier) activeApplier(st); }

  return { init, applyState, getGreeting, getDailyQuestion, getDailyFrench };
});
