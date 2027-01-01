// Запуск: node tests/shapes.test.js
const assert = require('assert');
const S = require('../src/shapes.js');

const words = ['я тебя люблю', 'love you', 'Лиза'];

// Сердце
{
  const rand = S.rng(1);
  const { heart, halo } = S.sampleHeart({ cx: 200, cy: 300, width: 240, cellW: 5, cellH: 7.5, words, rand });
  assert(heart.length > 300, `слишком мало символов в сердце: ${heart.length}`);
  assert(halo.length > 30, `слишком мало символов в ореоле: ${halo.length}`);
  for (const p of heart) {
    assert.notStrictEqual(p.ch, ' ');
    assert(Math.abs(p.x - 200) <= 120 + 5, 'символ сердца вне ширины');
  }
  const left = heart.filter((p) => p.x < 200).length;
  const right = heart.filter((p) => p.x > 200).length;
  assert(Math.abs(left - right) / heart.length < 0.1, 'сердце несимметрично');
}

// Ёлка
{
  const rand = S.rng(2);
  const tree = S.sampleTree({ cx: 200, top: 100, bottom: 500, halfWidth: 170, cellW: 5, cellH: 7.5, words, rand });
  assert(tree.length > 300, `слишком мало символов в ёлке: ${tree.length}`);
  for (const p of tree) {
    assert(p.y >= 100 && p.y <= 500 + 0.08 * 400, 'символ ёлки вне высоты');
    assert(p.tier >= 0 && p.tier < 6);
    assert(p.r >= 0 && p.r <= 1);
  }
  const top = tree.filter((p) => p.u < 0.05);
  assert(top.length > 0 && Math.max(...top.map((p) => Math.abs(p.x - 200))) < 40, 'верхушка слишком широкая');
  const bottom = tree.filter((p) => p.u > 0.9);
  assert(Math.max(...bottom.map((p) => Math.abs(p.x - 200))) > 120, 'низ ёлки слишком узкий');
}

// Детерминированность
{
  const a = S.rng(42), b = S.rng(42);
  for (let i = 0; i < 10; i++) assert.strictEqual(a(), b());
}

console.log('✓ все тесты пройдены');
