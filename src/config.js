/**
 * Персональные настройки открытки.
 * Меняй только этот файл — всё остальное подстроится само.
 */
window.LOVE_CONFIG = {
  /** Заголовок, который печатается сверху */
  title: 'для тебя',

  /** Слова, из которых собираются сердце и ёлка (без эмодзи — они плохо рисуются мелким шрифтом) */
  words: [
    'я тебя люблю', 'Лиза', 'love you', 'te amo', 'ich liebe dich',
    'моя любимая', 'kocham cię', 'ti amo', "je t'aime", 'seni seviyorum',
    'ты моё всё', 'volim te', 'Лиза',
  ],

  /** Имя «файла» в окне кода */
  codeFile: 'wish.ts',

  /** Строки кода. Подсветка строк идёт синхронно с анимацией (11 шагов) */
  code: [
    'const words = "я тебя люблю"',
    'const heart = fill(words)',
    'const fir = grow(heart)',
    'for (const branch of fir) {',
    '  await branch.unfold()',
    '}',
    'const light = fir.glow()',
    'light.spiralTo(fir.top)',
    'await heart.pause()',
    'heart.shine()',
    'return heart.wish()',
  ],

  /** Финальное послание — каждая строка появляется по очереди */
  message: [
    'с новым годом, Лиза ❤️',
    'ты — самое важное,',
    'что есть в моей жизни',
  ],

  /** Лёгкая вибрация в такт сердцу (работает только внутри Telegram) */
  haptics: true,
};
