/**
 * Окно «редактора кода» внизу экрана: подсветка синтаксиса,
 * активная строка и плавная прокрутка.
 */
(function (root) {
  'use strict';

  const KEYWORDS = new Set(['const', 'let', 'var', 'for', 'of', 'in', 'await', 'async', 'return', 'function', 'if', 'else', 'new']);
  const TOKEN_RE = /(\s+)|("[^"]*"?|'[^']*'?)|(\d+(?:\.\d+)?)|([A-Za-z_$][\w$]*)|([^\sA-Za-z_$\d"'])/g;

  const escapeHtml = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

  /** Превращает строку кода в HTML с подсветкой */
  function highlight(line) {
    let out = '';
    let m;
    TOKEN_RE.lastIndex = 0;
    while ((m = TOKEN_RE.exec(line))) {
      const [, ws, str, num, word, punct] = m;
      if (ws) out += ws;
      else if (str) out += `<span class="str">${escapeHtml(str)}</span>`;
      else if (num) out += `<span class="num">${num}</span>`;
      else if (word) {
        const cls = KEYWORDS.has(word) ? 'kw' : line[TOKEN_RE.lastIndex] === '(' ? 'fn' : 'id';
        out += `<span class="${cls}">${escapeHtml(word)}</span>`;
      } else out += `<span class="pn">${escapeHtml(punct)}</span>`;
    }
    return out;
  }

  class CodePanel {
    /**
     * @param {HTMLElement} el корневой .code
     * @param {{file:string, lines:string[], times:number[], visibleRows?:number, rowHeight?:number}} opts
     */
    constructor(el, { file, lines, times, visibleRows = 4, rowHeight = 20 }) {
      this.lines = lines;
      this.times = times;
      this.rows = visibleRows;
      this.rowH = rowHeight;
      this.current = -2;
      el.querySelector('.code-file').textContent = file;
      this.list = el.querySelector('.code-lines');
      this.list.innerHTML = lines
        .map((l, i) => `<div class="code-line"><span class="ln">${i + 1}</span><span class="src">${highlight(l)}</span></div>`)
        .join('');
      this.rowEls = Array.from(this.list.children);
    }

    /** Вызывается каждый кадр со временем анимации */
    update(t) {
      let cur = -1;
      for (let i = 0; i < this.lines.length; i++) if (t >= this.times[i]) cur = i;
      if (cur === this.current) return;
      this.current = cur;
      this.rowEls.forEach((r, i) => r.classList.toggle('active', i === cur));
      const maxOff = Math.max(0, this.lines.length - this.rows);
      const off = Math.min(maxOff, Math.max(0, cur - 2));
      this.list.style.transform = `translateY(${-off * this.rowH}px)`;
    }
  }

  root.CodePanel = CodePanel;
  root.highlightCode = highlight;
})(window);
