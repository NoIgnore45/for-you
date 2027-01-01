// Запуск: node tests/cards.test.js
const assert = require('assert');
const C = require('../src/cards.js');

// Экранирование HTML
assert.strictEqual(C.esc('<script>"&"'), '&lt;script&gt;&quot;&amp;&quot;');

// Выбор следующего индекса без повторов
for (let cur = 0; cur < 5; cur++) {
  for (let r = 0; r < 1; r += 0.25) {
    const next = C.nextNonRepeating(cur, 5, () => r);
    assert.notStrictEqual(next, cur, 'индекс не должен повторяться подряд');
    assert(next >= 0 && next < 5);
  }
}
assert.strictEqual(C.nextNonRepeating(0, 1, () => 0.5), 0);

const baseState = {
  adminNote: 'Скучаю, mon cœur 🤍',
  frenchIdx: 0,
  frenchFavs: [0],
  genshinPulled: ['liza_c6'],
  genshinLast: { id: 'liza_c6', element: 'Тепло · C6', icon: '👑', name: 'Лиза 5★', lore: 'Легендарка' },
  genshinFlash: true,
  reasonIdx: 1,
  comfortIdx: 0,
  coupons: { c1: true },
  serverCoupons: [
    { id: 'c1', icon: '☕', title: 'Кофе', desc: 'Утром', status: 'active' },
    { id: 'c2', icon: '🎬', title: 'Кино', desc: 'Вечером', status: 'done' },
  ],
  promises: { 0: true },
  wishes: [{ id: 1, text: 'Хочу в Париж', status: 'new', admin_reply: 'Обязательно полетим!' }],
  wishSent: false,
  wishDraft: '',
  hugs: 3,
};

// 1. Письмо + живая записка от админа
{
  const html = C.renderCardInner({ type: 'letter', tag: '01', title: 'Привет <Лиза>', paragraphs: ['Строка 1'], signature: 'твой' }, baseState);
  assert(html.includes('&lt;Лиза&gt;') && html.includes('Строка 1') && html.includes('Скучаю, mon cœur'));
}
// 2. Французская карточка
{
  const html = C.renderCardInner({ type: 'french', tag: '02', title: 'FR', items: [{ fr: 'Tu es mon étoile', pron: 'Тю э мон этуаль', ru: 'Ты звезда' }] }, baseState);
  assert(html.includes('Tu es mon étoile') && html.includes('в любимых') && html.includes('Тю э мон этуаль'));
}
// 3. Геншин 5★
{
  const html = C.renderCardInner({ type: 'genshin', tag: '03', title: 'Баннер', items: [{ id: 'liza_c6', name: 'Лиза 5★' }, { id: 'fontaine', name: 'Фонтейн' }] }, baseState);
  assert(html.includes('Лиза 5★') && html.includes('★ ★ ★ ★ ★') && html.includes('<b>1</b> из 2'));
}
// 4. Причины
{
  const html = C.renderCardInner({ type: 'reasons', tag: '04', title: 'Причины', items: ['А', 'Б', 'В'] }, baseState);
  assert(html.includes('2 / 3') && html.includes('Б'));
}
// 5. Купоны из БД (active + done)
{
  const html = C.renderCardInner({ type: 'coupons', tag: '05', title: 'Купоны', items: [] }, baseState);
  assert(html.includes('✓ ждёт тебя') && html.includes('★ исполнено'));
}
// 6. Поддержка
{
  const html = C.renderCardInner({ type: 'comfort', tag: '06', title: 'Поддержка', items: ['Я рядом'], button: 'Обнять' }, baseState);
  assert(html.includes('Я рядом') && html.includes('Обнять'));
}
// 7. Обещания
{
  const html = C.renderCardInner({ type: 'promises', tag: '07', title: 'Обещания', items: ['П1', 'П2'] }, baseState);
  assert(html.includes('зажжено звёзд: <b>1</b> из 2'));
}
// 8. Желания + ответ админа
{
  const h1 = C.renderCardInner({ type: 'wish', tag: '08', title: 'Желание', placeholder: 'введи' }, baseState);
  assert(h1.includes('wish-input') && h1.includes('Хочу в Париж') && h1.includes('Обязательно полетим!'));
  const h2 = C.renderCardInner({ type: 'wish', tag: '08', title: 'Желание', sentTitle: 'Улетело!' }, { ...baseState, wishSent: true });
  assert(h2.includes('Улетело!'));
}
// 9. Тепло
{
  const html = C.renderCardInner({ type: 'pulse', tag: '09', title: 'Тепло', backButton: 'Назад' }, baseState);
  assert(html.includes('<b>3</b>') && html.includes('Назад'));
}

console.log('✓ все тесты 9 карточек пройдены');
