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

// Рендер всех 7 типов карточек
const baseState = {
  reasonIdx: 1,
  comfortIdx: 0,
  coupons: { c1: true },
  promises: { 0: true },
  wishSent: false,
  wishDraft: '',
  hugs: 3,
};

{
  const html = C.renderCardInner({ type: 'letter', tag: '01', title: 'Привет <Лиза>', paragraphs: ['Строка 1'], signature: 'твой' }, baseState);
  assert(html.includes('&lt;Лиза&gt;'));
  assert(html.includes('Строка 1'));
  assert(html.includes('letter-seal'));
}
{
  const html = C.renderCardInner({ type: 'reasons', tag: '02', title: 'Причины', items: ['А', 'Б', 'В'] }, baseState);
  assert(html.includes('2 / 3'));
  assert(html.includes('Б'));
}
{
  const html = C.renderCardInner({ type: 'coupons', tag: '03', title: 'Купоны', items: [{ id: 'c1', icon: '☕', title: 'Кофе', desc: 'Утром' }, { id: 'c2', icon: '🎬', title: 'Кино', desc: 'Вечером' }] }, baseState);
  assert(html.includes('coupon used'));
  assert(html.includes('✓ ждёт тебя'));
  assert(html.includes('взять'));
}
{
  const html = C.renderCardInner({ type: 'comfort', tag: '04', title: 'Поддержка', items: ['Я рядом'], button: 'Обнять' }, baseState);
  assert(html.includes('Я рядом') && html.includes('Обнять'));
}
{
  const html = C.renderCardInner({ type: 'promises', tag: '05', title: 'Обещания', items: ['П1', 'П2'] }, baseState);
  assert(html.includes('зажжено звёзд: <b>1</b> из 2'));
}
{
  const h1 = C.renderCardInner({ type: 'wish', tag: '06', title: 'Желание', placeholder: 'введи' }, baseState);
  assert(h1.includes('wish-input'));
  const h2 = C.renderCardInner({ type: 'wish', tag: '06', title: 'Желание', sentTitle: 'Улетело!' }, { ...baseState, wishSent: true });
  assert(h2.includes('Улетело!'));
}
{
  const html = C.renderCardInner({ type: 'pulse', tag: '07', title: 'Тепло', backButton: 'Назад' }, baseState);
  assert(html.includes('<b>3</b>') && html.includes('Назад'));
}

console.log('✓ все тесты карточек пройдены');
