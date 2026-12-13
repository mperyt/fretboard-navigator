// Neckster: small reusable controls in Material style, drawn with the app's colour tokens (styles in style.css,
// section "Building blocks"). No DOM outside the element passed in; no state of the app.
// - menu(host, opts): a button that opens a list of choices (role="listbox"); it replaces a native <select>.
import { icon } from './icons.js';

const esc = x =>
  String(x).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
let uid = 0;

// Menu. host: an empty element in the page. Call menu() again on every render with the current options:
//   items: [[value, text], ...] (a third element, true, draws a line above the item: actions after choices); value: the selected value; label: what is chosen (the list's name, and the
//   button's name before the value); text: the button's text (default: the selected item's text); short: a
//   shorter text shown instead at 700 px wide and below;
//   tip: tooltip of the button; chip: draw the button as a chip; onSelect(value): called when a new value is picked
//   (always: also when the selected one is picked again).
// Mouse: click the button, then an item; a click outside closes it. Keyboard: ↓ ↑ Enter or Space open the list on
// the selected item; ↓ ↑ Home End move; Enter or Space pick; Esc closes; a letter jumps to the next item starting
// with it (type several letters quickly to match more); Tab closes and moves on.
export function menu(host, opts) {
  const m = host._menu || (host._menu = makeMenu(host));
  m.update(opts);
  return m;
}

function makeMenu(host) {
  const id = 'mk' + ++uid;
  host.classList.add('mk-menu');
  host.innerHTML = `<button type="button" class="mk-mbtn" aria-haspopup="listbox" aria-expanded="false" aria-controls="${id}"><span class="mk-mval"></span>${icon('arrow_drop_down')}</button><ul class="mk-list" id="${id}" role="listbox" tabindex="-1" hidden></ul>`;
  const btn = host.firstElementChild,
    list = host.lastElementChild;
  let o = { items: [] },
    typed = '',
    typedAt = 0;
  const opts = () => [...list.querySelectorAll('[role=option]')];
  const isOpen = () => !list.hidden;
  const render = () => {
    list.setAttribute('aria-label', o.label || '');
    list.innerHTML = o.items
      .map(
        ([v, t, sep], i) =>
          `<li role="option" id="${id}-${i}" tabindex="-1" data-v="${esc(v)}"${sep ? ' class="mk-sep"' : ''} aria-selected="${String(v) === String(o.value)}">${icon('check')}<span>${esc(t)}</span></li>`,
      )
      .join('');
  };
  const open = (at = 'sel') => {
    if (!o.items.length) return;
    typed = '';
    render();
    list.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    // open upwards when there is no room below; move left when it would leave the window on the right
    host.classList.remove('up');
    list.style.left = '';
    const r = list.getBoundingClientRect();
    if (r.right > innerWidth - 8) list.style.left = `${Math.min(0, innerWidth - 8 - r.right)}px`;
    if (r.bottom > innerHeight - 8 && btn.getBoundingClientRect().top > r.height + 8) host.classList.add('up');
    const it = opts();
    (at === 'last' ? it[it.length - 1] : it.find(x => x.getAttribute('aria-selected') === 'true') || it[0]).focus();
  };
  const close = (focus = true) => {
    if (!isOpen()) return;
    list.hidden = true;
    btn.setAttribute('aria-expanded', 'false');
    if (focus) btn.focus();
  };
  const pick = li => {
    close();
    const v = o.items[opts().indexOf(li)];
    if (v && (o.always || String(v[0]) !== String(o.value)) && o.onSelect) o.onSelect(v[0]);
  };
  btn.onclick = () => (isOpen() ? close() : open());
  btn.onkeydown = e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      open(e.key === 'ArrowUp' && o.value == null ? 'last' : 'sel');
    }
  };
  list.onclick = e => {
    const li = e.target.closest('[role=option]');
    if (li) pick(li);
  };
  list.onkeydown = e => {
    const it = opts(),
      i = it.indexOf(document.activeElement),
      go = j => it[Math.max(0, Math.min(it.length - 1, j))].focus();
    const k = e.key;
    if (k === 'Tab') return close(false);
    // every other key is the menu's: the page's shortcuts must not see it
    e.preventDefault();
    e.stopPropagation();
    if (k === 'ArrowDown') go(i + 1);
    else if (k === 'ArrowUp') go(i - 1);
    else if (k === 'Home' || k === 'PageUp') go(0);
    else if (k === 'End' || k === 'PageDown') go(it.length - 1);
    else if (k === 'Enter' || k === ' ') {
      if (i >= 0) pick(it[i]);
    } else if (k === 'Escape') close();
    else if (k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      // type-ahead: one letter jumps to the next item starting with it, several letters typed quickly match more
      const now = Date.now();
      typed = now - typedAt < 700 ? typed + k.toLowerCase() : k.toLowerCase();
      typedAt = now;
      const one = [...typed].every(c => c === typed[0]),
        q = one ? typed[0] : typed,
        txt = li => li.textContent.trim().toLowerCase(),
        from = one ? i + 1 : Math.max(0, i);
      const order = it.slice(from).concat(it.slice(0, from)),
        hit = order.find(li => txt(li).startsWith(q));
      if (hit) hit.focus();
    }
  };
  document.addEventListener('click', e => {
    if (isOpen() && !host.contains(e.target)) close(false);
  });
  return {
    btn,
    list,
    open,
    close,
    isOpen,
    update(n) {
      o = n;
      const cur = o.items.find(x => String(x[0]) === String(o.value)),
        text = o.text != null ? o.text : cur ? cur[1] : '';
      btn.classList.toggle('mk-chipbtn', !!o.chip);
      // a short text, if given, replaces the text on narrow screens (style.css)
      btn.querySelector('.mk-mval').innerHTML =
        o.short != null
          ? `<span class="mk-long">${esc(text)}</span><span class="mk-short">${esc(o.short)}</span>`
          : esc(text);
      btn.setAttribute('aria-label', o.label ? `${o.label}: ${text}` : text);
      if (o.tip) btn.dataset.tip = o.tip;
      else delete btn.dataset.tip;
      if (isOpen()) {
        const f = opts().indexOf(document.activeElement);
        render();
        const it = opts();
        if (it.length) it[Math.max(0, Math.min(it.length - 1, f))].focus();
      }
    },
  };
}
