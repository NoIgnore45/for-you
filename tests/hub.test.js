// Запуск: node tests/hub.test.js
const assert = require('assert');
const H = require('../src/hub.js');
const G = require('../src/splash.js');
const T = require('../src/tools.js');
const TH = require('../src/themes.js');
const WB = require('../src/wish-banner.js');

// Приветствие по времени суток
assert.strictEqual(H.getGreeting(8, 'Лиза'), 'Bonjour, Лиза');
assert.strictEqual(H.getGreeting(14, 'Кирилл'), 'Coucou, Кирилл');
assert.strictEqual(H.getGreeting(20, 'Лиза'), 'Bonsoir, Лиза');
assert.strictEqual(H.getGreeting(2, 'Лиза'), 'Bonne nuit, Лиза');

// Точный календарный расчёт «мы вместе» (2026-09-11 -> 2027-01-01 = ровно 3 месяца и 21 день!)
assert.strictEqual(G.calcCalendarTogether('', new Date()), null);
assert.strictEqual(G.calcCalendarTogether('bad', new Date()), null);
const exact = G.calcCalendarTogether('2026-09-11', new Date(2027, 0, 1, 21, 30, 0));
assert.strictEqual(exact.years, 0);
assert.strictEqual(exact.months, 3);
assert.strictEqual(exact.days, 21);
assert.strictEqual(exact.headline, '3 месяца и 21 день');
assert.strictEqual(exact.since, 'с 11 сентября 2026');

const yearLater = G.calcCalendarTogether('2026-09-11', new Date(2027, 8, 11, 10, 5, 0));
assert.strictEqual(yearLater.years, 1);
assert.strictEqual(yearLater.months, 0);
assert.strictEqual(yearLater.days, 0);
assert.strictEqual(yearLater.headline, '1 год');

// 5 режимов интерактивного счётчика на главном экране
const modes = G.calcCounterModes('2026-09-11', new Date(2027, 0, 1, 21, 30, 0));
assert.strictEqual(modes.length, 5);
assert.strictEqual(modes[0].main, '3 месяца и 21 день');
assert(modes[1].main.includes('112'));
assert(modes[2].main.includes('ударов сердца'));
assert.strictEqual(modes[3].main, 'До 4 месяцев — 10 дней');
assert.strictEqual(modes[4].main, 'До годовщины — 253 дня');

// Склонения
assert.strictEqual(G.plural(1, 'день', 'дня', 'дней'), 'день');
assert.strictEqual(G.plural(2, 'день', 'дня', 'дней'), 'дня');
assert.strictEqual(G.plural(11, 'день', 'дня', 'дней'), 'дней');
assert.strictEqual(G.plural(21, 'день', 'дня', 'дней'), 'день');
assert.strictEqual(G.plural(3, 'месяц', 'месяца', 'месяцев'), 'месяца');

// Строгий контроль доступа: только Кирилл и Лиза (@cherby0)
const cfgAccess = { kirillId: 5216996562, kirillUsername: 'noignore1', lizaUsername: 'cherby0' };
assert.deepStrictEqual(
  G.evaluateAccess({ tgUser: { id: 5216996562, username: 'NoIgnore1' }, cfgAccess, hasKey: false, isLocal: false }),
  { allowed: true, role: 'kirill' },
);
assert.deepStrictEqual(
  G.evaluateAccess({ tgUser: { id: 123456, username: 'Cherby0' }, cfgAccess, hasKey: false, isLocal: false }),
  { allowed: true, role: 'liza' },
);
const stranger = G.evaluateAccess({ tgUser: { id: 999999, username: 'random_person' }, cfgAccess, hasKey: true, isLocal: false });
assert.strictEqual(stranger.allowed, false);
assert.strictEqual(stranger.reason, 'not_allowed');

const bareWeb = G.evaluateAccess({ tgUser: null, cfgAccess, hasKey: false, isLocal: false });
assert.strictEqual(bareWeb.allowed, false);
assert.strictEqual(bareWeb.reason, 'telegram_only');

const keyWeb = G.evaluateAccess({ tgUser: null, cfgAccess, hasKey: true, isLocal: false, roleHint: 'kirill' });
assert.deepStrictEqual(keyWeb, { allowed: true, role: 'kirill' });

// Вопрос дня и фраза дня стабильны в пределах суток и меняются на следующий день
const qList = ['Q1', 'Q2', 'Q3'];
assert.strictEqual(H.getDailyQuestion(qList, new Date(2027, 0, 1)), H.getDailyQuestion(qList, new Date(2027, 0, 1)));
assert.notStrictEqual(H.getDailyQuestion(qList, new Date(2027, 0, 1)), H.getDailyQuestion(qList, new Date(2027, 0, 2)));

const frList = [{ fr: 'A' }, { fr: 'B' }, { fr: 'C' }];
assert.strictEqual(H.getDailyFrench(frList, new Date(2027, 0, 1)).fr, H.getDailyFrench(frList, new Date(2027, 0, 1)).fr);
assert.notStrictEqual(H.getDailyFrench(frList, new Date(2027, 0, 1)).fr, H.getDailyFrench(frList, new Date(2027, 0, 2)).fr);

// Инструменты Лизы: таймер смолы, калькулятор круток, таланты Геншина, Помодоро
const baseMs = Date.UTC(2027, 0, 1, 10, 0, 0);
const resin = T.calcResin(80, baseMs, baseMs + 16 * 60 * 1000); // +2 смолы за 16 минут
assert.strictEqual(resin.current, 82);
assert.strictEqual(resin.max, 200);
assert.strictEqual(resin.isFull, false);

const pity = T.calcPity(16000, 10, 40, false); // 100 + 10 = 110 круток, открутка 40
assert.strictEqual(pity.totalWishes, 110);
assert.strictEqual(pity.toSoft, 34);
assert.strictEqual(pity.toHard, 50);
assert.strictEqual(pity.toGuar, 140);

const sun = T.getTodayGenshinDomains(new Date(2027, 0, 3)); // Воскресенье
assert.strictEqual(sun.isSunday, true);
const fri = T.getTodayGenshinDomains(new Date(2027, 0, 1)); // Пятница (2027-01-01)
assert.strictEqual(fri.isSunday, false);
assert.strictEqual(fri.items.length, 6);

assert.strictEqual(T.formatTimeMMSS(1505), '25:05');

// Живые темы оформления (8 тем: 6 тёмных + 2 светлые)
assert.strictEqual(TH.THEMES.length, 8);
assert.strictEqual(TH.THEMES.filter((x) => x.isLight).length, 2);
assert.strictEqual(TH.getById('fontaine').id, 'fontaine');
assert.strictEqual(TH.getById('latte').isLight, true);
assert.strictEqual(TH.getById('porcelain').isLight, true);
assert.strictEqual(TH.getById('unknown_id').id, 'obsidian');
for (const th of TH.THEMES) {
  assert(th.vars['--bg'] && th.vars['--ink'] && th.vars['--champagne'] && th.canvas && th.canvas.bg);
}

// Иллюстрированный 5★ баннер «Только для Лизы»
const genshinIds = ['liza_c6', 'fontaine', 'resin', 'smile_r5', 'teyvat_star', 'garant'];
for (const id of genshinIds) {
  const svg = WB.getItemArt(id);
  assert(svg.includes('<svg'), `SVG art missing for ${id}`);
}
assert(WB.getBannerHeroArt().includes('<svg'));
const fakeItems = genshinIds.map((id, i) => ({ id, name: `Item ${i}`, element: '5★', lore: 'Lore' }));
const htmlBanner = WB.renderBannerCard(fakeItems, ['liza_c6', 'fontaine'], fakeItems[0]);
assert.strictEqual((htmlBanner.match(/class="wb-slot(?:\s|")/g) || []).length, 6);
assert(htmlBanner.includes('Item 0'));

console.log('✓ все тесты хаба, таймера, доступа, тем, баннера и инструментов пройдены');
