// Запуск: node tests/hub.test.js
const assert = require('assert');
const H = require('../src/hub.js');

// Приветствие по времени суток
assert(H.getGreeting(8, 'Лиза').includes('Bonjour, Лиза'));
assert(H.getGreeting(14, 'Лиза').includes('Coucou'));
assert(H.getGreeting(20, 'Лиза').includes('Bonsoir'));
assert(H.getGreeting(2, 'Лиза').includes('Bonne nuit, Лиза'));

// Счётчик «мы вместе»
assert.strictEqual(H.formatTogether('', new Date()), null);
assert.strictEqual(H.formatTogether('bad', new Date()), null);
const res = H.formatTogether('2026-01-01', new Date(2027, 0, 1, 5, 30, 0));
assert.strictEqual(res.days, 365);
assert.strictEqual(res.hours, 5);
assert.strictEqual(res.mins, 30);
assert(res.label.includes('365 дней'));

// Склонения
assert.strictEqual(H.plural(1, 'день', 'дня', 'дней'), 'день');
assert.strictEqual(H.plural(2, 'день', 'дня', 'дней'), 'дня');
assert.strictEqual(H.plural(11, 'день', 'дня', 'дней'), 'дней');
assert.strictEqual(H.plural(21, 'день', 'дня', 'дней'), 'день');

// Фраза дня на французском
const list = [{ fr: 'A' }, { fr: 'B' }, { fr: 'C' }];
const d1 = H.getDailyFrench(list, new Date(2027, 0, 1));
const d2 = H.getDailyFrench(list, new Date(2027, 0, 1));
const d3 = H.getDailyFrench(list, new Date(2027, 0, 2));
assert.strictEqual(d1.fr, d2.fr);
assert.notStrictEqual(d1.fr, d3.fr);

console.log('✓ все тесты хаба пройдены');
