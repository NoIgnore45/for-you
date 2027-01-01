/**
 * Полезные инструменты для Лизы:
 *  • Трекер Геншина: таймер смолы (до 200), калькулятор круток/гаранта, фарм талантов на сегодня
 *  • Форматтер времени для таймера Помодоро и музыкального плеера
 * Чистые функции экспортируются для Node-тестов (tests/hub.test.js).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LoveTools = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const MAX_RESIN = 200;
  const SEC_PER_RESIN = 480; // 8 минут

  /**
   * Рассчитывает текущую смолу с учётом регенерации (+1 каждые 8 мин)
   * и точное время заполнения до 160 и 200.
   */
  function calcResin(savedResin, savedAtMs, nowMs) {
    const base = Math.max(0, Math.min(MAX_RESIN, Math.floor(Number(savedResin) || 0)));
    const now = typeof nowMs === 'number' ? nowMs : Date.now();
    const savedAt = typeof savedAtMs === 'number' && savedAtMs > 0 ? savedAtMs : now;
    const elapsedSec = Math.max(0, (now - savedAt) / 1000);
    const gained = Math.floor(elapsedSec / SEC_PER_RESIN);
    const current = Math.min(MAX_RESIN, base + gained);
    const isFull = current >= MAX_RESIN;

    const secsIntoCurrent = elapsedSec % SEC_PER_RESIN;
    const nextInSec = isFull ? 0 : Math.ceil(SEC_PER_RESIN - secsIntoCurrent);

    const remTo200Sec = isFull ? 0 : Math.max(0, (MAX_RESIN - current - 1) * SEC_PER_RESIN + nextInSec);
    const remTo160Sec = current >= 160 ? 0 : Math.max(0, (160 - current - 1) * SEC_PER_RESIN + nextInSec);

    const fmtClock = (addSec) => {
      const d = new Date(now + addSec * 1000);
      return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    };
    const fmtDur = (sec) => {
      if (sec <= 0) return 'готово';
      const h = Math.floor(sec / 3600);
      const m = Math.ceil((sec % 3600) / 60);
      return h > 0 ? `${h} ч ${m} мин` : `${m} мин`;
    };

    return {
      current,
      max: MAX_RESIN,
      pct: Math.round((current / MAX_RESIN) * 100),
      isFull,
      nextIn: fmtDur(nextInSec),
      to160: remTo160Sec > 0 ? `${fmtDur(remTo160Sec)} (в ${fmtClock(remTo160Sec)})` : 'уже ≥ 160',
      to200: isFull ? 'смола полная' : `${fmtDur(remTo200Sec)} (в ${fmtClock(remTo200Sec)})`,
    };
  }

  /**
   * Калькулятор круток и гаранта Genshin Impact.
   */
  function calcPity(primos, fates, pity, guaranteed) {
    const p = Math.max(0, Math.floor(Number(primos) || 0));
    const f = Math.max(0, Math.floor(Number(fates) || 0));
    const curPity = Math.max(0, Math.min(89, Math.floor(Number(pity) || 0)));
    const isGuar = Boolean(guaranteed);

    const fromPrimos = Math.floor(p / 160);
    const totalWishes = fromPrimos + f;
    const toSoft = Math.max(0, 74 - curPity);
    const toHard = Math.max(0, 90 - curPity);
    const toGuar = isGuar ? toHard : (180 - curPity);
    const enoughFor5Star = totalWishes >= toSoft;
    const enoughForGuar = totalWishes >= toGuar;

    let verdict = 'Копим примогемы дальше';
    if (enoughForGuar) verdict = 'Хватает на 100% гарант ивентовой 5★';
    else if (totalWishes >= toHard) verdict = isGuar ? 'Гарант 5★ уже в кармане' : 'Хватает на 5★ (шанс 50/50)';
    else if (enoughFor5Star) verdict = 'Хватает до софт-пити (74+)';

    return {
      totalWishes,
      fromPrimos,
      toSoft,
      toHard,
      toGuar,
      enoughForGuar,
      verdict,
    };
  }

  /**
   * Расписание подземелий талантов Genshin Impact на сегодня (по дню недели).
   */
  function getTodayGenshinDomains(nowDate) {
    const d = nowDate || new Date();
    const dow = d.getDay(); // 0=вс, 1=пн, 2=вт, 3=ср, 4=чт, 5=пт, 6=сб
    const daysRu = ['Воскресенье', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота'];
    if (dow === 0) {
      return {
        dayName: daysRu[dow],
        isSunday: true,
        items: [{ region: 'Все регионы', books: 'Открыты все подземелья талантов и оружия' }],
      };
    }
    const slot = (dow === 1 || dow === 4) ? 0 : ((dow === 2 || dow === 5) ? 1 : 2);
    const table = [
      [
        { region: 'Фонтейн', books: 'Беспристрастие (Нёвиллет, Лини, Арлекино)' },
        { region: 'Натлан', books: 'Соперничество (Мавуика, Муалани)' },
        { region: 'Сумеру', books: 'Наставления (Тигнари, Сайно)' },
        { region: 'Инадзума', books: 'Бренность (Ёимия, Кокоми)' },
        { region: 'Ли Юэ', books: 'Процветание (Сяо, Кэ Цин, Шэнь Хэ)' },
        { region: 'Мондштадт', books: 'Свобода (Тарталья, Кли, Диона)' },
      ],
      [
        { region: 'Фонтейн', books: 'Справедливость (Фурина, Клоринда, Шарлотта)' },
        { region: 'Натлан', books: 'Сжигание (Кинич, Шилонен, Ситлали)' },
        { region: 'Сумеру', books: 'Остроумие (Нахида, Аль-Хайтам, Лайла)' },
        { region: 'Инадзума', books: 'Изящество (Аяка, Аято, Итто)' },
        { region: 'Ли Юэ', books: 'Усердие (Гань Юй, Ху Тао, Кадзуха)' },
        { region: 'Мондштадт', books: 'Борьба (Дилюк, Беннет, Эола, Мона)' },
      ],
      [
        { region: 'Фонтейн', books: 'Порядок (Ризли, Навия, Шеврёз)' },
        { region: 'Натлан', books: 'Раздор (Часка, Оророн, Вареса)' },
        { region: 'Сумеру', books: 'Честность (Странник, Нилу, Дэхья)' },
        { region: 'Инадзума', books: 'Свет (Райдэн, Яэ Мико, Горо)' },
        { region: 'Ли Юэ', books: 'Золото (Чжун Ли, Е Лань, Бай Чжу)' },
        { region: 'Мондштадт', books: 'Поэзия (Венти, Фишль, Альбедо)' },
      ],
    ];
    return { dayName: daysRu[dow], isSunday: false, items: table[slot] };
  }

  function formatTimeMMSS(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${String(r).padStart(2, '0')}`;
  }

  return { calcResin, calcPity, getTodayGenshinDomains, formatTimeMMSS };
});
