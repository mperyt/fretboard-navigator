// Neckster: small reusable controls in Material style, drawn with the app's colour tokens (styles in style.css,
// section "Building blocks"). No DOM outside the element passed in; no state of the app.
// - menu(host, opts): a button that opens a list of choices (role="listbox"); it replaces a native <select>.
// - picker(host, opts): a captioned field (caption above the value, one button) that opens a popover of choices
//   (role="listbox"), in groups, as a list or a grid, right under the field on a phone too.
// - popover(btn, panel, opts): the open/close behaviour of any panel opened by a button (Preferences).
// - seg(id, items, value, on): a row of toggle buttons (segmented buttons).
// - tooltips(): the one tooltip box (#tipbox) for every element with data-tip.
// - $(id) and esc(text): getElementById, and text made safe for HTML.
import { icon } from './icons.js';

export const $ = id => document.getElementById(id);
export const esc = x =>
  String(x).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
let uid = 0;

// Menu. host: an empty element in the page. Call menu() again on every render with the current options:
//   items: [[value, text], ...] (a third element, true, draws a line above the item: actions after choices); value: the selected value; label: what is chosen (the list's name, and the
//   button's name before the value); text: the button's text (default: the selected item's text); short: a
//   shorter text shown instead at 700 px wide and below;
//   tip: tooltip of the button; chip: draw the button as a chip; onSelect(value): called when a new value is picked
//   icon, on, title: a round icon button instead of a text one (toolbar; filled when on) and a heading in the list;
//   actions: the items are things to do, not choices (role="menu", no check mark);
//   (always: also when the selected one is picked again); mark: {icon, label}: an icon before the button's text,
//   which turns italic (class mk-marked); label is added to the button's name in brackets (e.g. a modified preset).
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
  // opts.actions: things to do instead of choices (role=menu)
  const role = () => (o.actions ? 'menuitem' : 'option');
  const opts = () => [...list.querySelectorAll('[role=option], [role=menuitem]')];
  const isOpen = () => !list.hidden;
  const render = () => {
    list.setAttribute('aria-label', o.label || '');
    if (o.help) list.setAttribute('aria-describedby', id + '-h');
    list.setAttribute('role', o.actions ? 'menu' : 'listbox');
    list.innerHTML =
      (o.help ? `<li role="presentation" class="mk-help" id="${id}-h">${esc(o.help)}</li>` : '') +
      (o.title ? `<li role="presentation" class="mk-title">${esc(o.title)}</li>` : '') +
      o.items
        .map(
          ([v, t, sep], i) =>
            `<li role="${role()}" id="${id}-${i}" tabindex="-1" data-v="${esc(v)}"${sep ? ' class="mk-sep"' : ''}${o.actions ? '' : ` aria-selected="${String(v) === String(o.value)}"`}>${o.actions ? '' : icon('check')}<span>${esc(t)}</span></li>`,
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
    list.style.left = list.style.maxHeight = '';
    const r = list.getBoundingClientRect(),
      W = document.documentElement.clientWidth; // phones widen innerWidth when the list leaves the window
    if (r.right > W - 8) list.style.left = `${Math.min(0, W - 8 - r.right)}px`;
    const b = btn.getBoundingClientRect(),
      under = innerHeight - b.bottom - 12;
    if (r.bottom > innerHeight - 8 && b.top > r.height + 8) host.classList.add('up');
    else if (phone() && r.bottom > innerHeight - 8) {
      // no room for the whole list on either side: the side with more of it, the list scrolls inside
      const up = b.top - 12 > under;
      host.classList.toggle('up', up);
      list.style.maxHeight = Math.max(96, up ? b.top - 12 : under) + 'px';
    }
    const it = opts();
    const f = at === 'last' ? it[it.length - 1] : it.find(x => x.getAttribute('aria-selected') === 'true') || it[0];
    // the arrows must not leave a choice under the help, which stays at the top
    list.style.scrollPaddingTop = (list.querySelector('.mk-help')?.offsetHeight || 0) + 'px';
    f.focus({ preventScroll: phone() });
    if (phone()) showIn(list, f);
  };
  const close = (focus = true) => {
    if (!isOpen()) return;
    list.hidden = true;
    btn.setAttribute('aria-expanded', 'false');
    if (focus) btn.focus({ preventScroll: phone() });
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
    const li = e.target.closest('li[data-v]');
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
      btn.setAttribute('aria-haspopup', o.actions ? 'menu' : 'listbox');
      const cur = o.items.find(x => String(x[0]) === String(o.value)),
        text = o.text != null ? o.text : cur ? cur[1] : '';
      btn.classList.toggle('mk-chipbtn', !!o.chip);
      btn.classList.toggle('mk-marked', !!o.mark);
      btn.classList.toggle('mk-iconbtn', !!o.icon);
      btn.classList.toggle('on', !!o.on);
      // a short text, if given, replaces the text on narrow screens (style.css)
      btn.querySelector('.mk-mval').innerHTML = o.icon
        ? icon(o.icon) + `<span class="sl">${esc(o.title || '')}</span>`
        : (o.mark ? `<span class="mk-mark">${icon(o.mark.icon)}</span>` : '') +
          (o.short != null
            ? `<span class="mk-long">${esc(text)}</span><span class="mk-short">${esc(o.short)}</span>`
            : esc(text));
      const name = o.mark ? `${text} (${o.mark.label})` : text;
      btn.setAttribute('aria-label', o.name || (o.label ? `${o.label}: ${name}` : name));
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

// Popovers (picker() and Preferences). Wide windows: the panel opens under its button (moved left when it would leave
// the window). 600 px wide and below: a sheet at the bottom of the window (style.css). One is open at a time.
const SHEET = '(max-width: 600px)';
let openPop = null;
// btn: the panel is anchored to it (opts.anchor), on a phone too, where the other panels are sheets at the bottom.
function place(panel, btn, whole) {
  panel.style.left = '';
  if (btn) {
    anchored(panel, btn, whole);
    if (panel.classList.contains('at')) return;
  }
  if (matchMedia(SHEET).matches) return;
  const r = panel.getBoundingClientRect();
  if (r.right > innerWidth - 8) panel.style.left = `${Math.max(8 - r.left, innerWidth - 8 - r.right)}px`;
}
// A phone: the panel right under its button (above it when there is clearly more room there), inside the part of the
// window in view, scrolling inside when it is higher than the room. Placed again when the page scrolls or its size
// changes, so it stays with its button.
const phone = () => document.documentElement.classList.contains('cmp') || matchMedia(SHEET).matches;
function anchored(panel, btn, whole) {
  const on = phone();
  panel.classList.toggle('at', on);
  for (const p of ['top', 'left', 'maxHeight', 'minWidth']) panel.style[p] = '';
  if (!on) return;
  const v = window.visualViewport,
    x0 = v ? v.offsetLeft : 0,
    y0 = v ? v.offsetTop : 0,
    vw = v ? v.width : innerWidth,
    vh = v ? v.height : innerHeight,
    r = btn.getBoundingClientRect(),
    under = y0 + vh - r.bottom - 12,
    over = r.top - y0 - 12;
  panel.style.minWidth = Math.min(r.width, vw - 16) + 'px';
  const h = panel.offsetHeight,
    up = h > under && under < 180 && over > under,
    room = Math.max(96, up ? over : under),
    ph = whole ? h : Math.min(h, room); // whole: a few buttons, never scrolled inside; over its button if it must
  if (!whole) panel.style.maxHeight = room + 'px';
  panel.style.left = Math.max(x0 + 8, Math.min(r.left, x0 + vw - panel.offsetWidth - 8)) + 'px';
  panel.style.top = Math.max(y0 + 8, Math.min(up ? r.top - 4 - ph : r.bottom + 4, y0 + vh - ph - 8)) + 'px';
}
// Shows el inside box without moving the page (scrollIntoView would move it too).
function showIn(box, el) {
  const b = box.getBoundingClientRect(),
    r = el.getBoundingClientRect();
  const top = b.top + 4 + (box.querySelector('.mk-help')?.offsetHeight || 0);
  if (r.top < top) box.scrollTop -= top - r.top;
  else if (r.bottom > b.bottom - 4) box.scrollTop += r.bottom - b.bottom + 4;
}
// btn opens panel; wrap holds both (a click outside it closes the panel). opts.onOpen() before showing,
// opts.focus() gives the element to focus once shown. Esc closes and puts the focus back on the button; Tab out of
// the panel closes it. The panel keeps every key it gets: the page's shortcuts never see them.
export function popover(btn, panel, wrap, opts = {}) {
  // opts.cls: open is this class on the panel, not hidden (a panel that is part of the page on a desktop)
  const isOpen = () => (opts.cls ? panel.classList.contains(opts.cls) : !panel.hidden),
    show = on => (opts.cls ? panel.classList.toggle(opts.cls, on) : (panel.hidden = !on));
  const close = (focus = true) => {
    if (!isOpen()) return;
    show(false);
    btn.setAttribute('aria-expanded', 'false');
    if (openPop && openPop.panel === panel) openPop = null;
    if (focus) btn.focus({ preventScroll: true });
  };
  // opts.anchor: the panel is anchored to the button on a phone too (true, or a function that says when)
  const at = () => (typeof opts.anchor === 'function' ? opts.anchor() : !!opts.anchor);
  const again = () => isOpen() && at() && place(panel, btn, !!opts.cls);
  if (opts.anchor) {
    addEventListener('scroll', again, { passive: true });
    addEventListener('resize', again);
    if (window.visualViewport) for (const ev of ['scroll', 'resize']) visualViewport.addEventListener(ev, again);
    // a choice in it may add or remove a control
    if (opts.cls && typeof ResizeObserver === 'function') new ResizeObserver(again).observe(panel);
  }
  const open = () => {
    if (openPop && openPop.panel !== panel) openPop.close(false);
    if (opts.onOpen) opts.onOpen();
    show(true);
    btn.setAttribute('aria-expanded', 'true');
    openPop = { panel, close };
    panel.classList.remove('at');
    place(panel, at() ? btn : null, !!opts.cls);
    const f = opts.focus ? opts.focus() : panel.querySelector('button');
    if (f) {
      f.focus({ preventScroll: true });
      if (panel.classList.contains('at')) showIn(panel, f);
      else if (f.scrollIntoView) f.scrollIntoView({ block: 'nearest' });
    }
  };
  btn.addEventListener('click', () => (isOpen() ? close() : open()));
  btn.addEventListener('keydown', e => {
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !isOpen()) {
      e.preventDefault();
      e.stopPropagation();
      open();
    }
  });
  panel.addEventListener('keydown', e => {
    if (e.key === 'Tab' || !isOpen()) return; // closed: part of the page (opts.cls), its keys are the page's
    e.stopPropagation();
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    }
  });
  panel.addEventListener('focusout', e => {
    if (isOpen() && e.relatedTarget && !wrap.contains(e.relatedTarget)) close(false);
  });
  document.addEventListener('click', e => {
    // a choice that redraws the panel removes the clicked element: that click was inside
    if (isOpen() && e.target.isConnected && !wrap.contains(e.target)) close(false);
  });
  const x = panel.querySelector('.pk-x');
  if (x) x.addEventListener('click', () => close());
  return { open, close, isOpen };
}

// Picker: a field with a visible caption above its value, in one button, that opens a popover of choices.
// Call it again on every render. opts:
//   caption: the caption (also the list's name); value: the text shown under it; ghosts: other texts the value can
//   take (the field keeps room for the longest, so its width does not change); sel: the selected value;
//   groups: [{title, items: [{v, html, text, dis}]}] (html: the option's content, text: its plain text for
//   type-ahead; dis: shown but not chosen); cols: lay the options out in a grid of that many columns;
//   foot: html under the list; tip: tooltip of the button; label: aria-label of the button (default caption: value);
//   onSelect(v): called when an option is chosen (always: also the selected one).
// Keys: ↓ ↑ open it on the selected option; in the list ↓ ↑ (and ← → in a grid) move, Home End, Enter or Space
// pick, Esc closes, a letter jumps to the next option starting with it, Tab closes. One click or tap picks and closes.
export function picker(host, opts) {
  const p = host._pick || (host._pick = makePicker(host));
  p.update(opts);
  return p;
}
function makePicker(host) {
  const id = 'pk' + ++uid;
  host.classList.add('pk');
  host.innerHTML = `<button type="button" class="pk-btn" aria-haspopup="listbox" aria-expanded="false" aria-controls="${id}-pop"><span class="pk-txt"><span class="pk-cap"></span><span class="pk-val"></span></span>${icon('expand_more')}</button><div class="pk-pop" id="${id}-pop" hidden><div class="pk-head"><b class="pk-title" id="${id}-t"></b><button type="button" class="pk-x">${icon('close')}</button></div><div class="pk-body" role="listbox" tabindex="-1" aria-labelledby="${id}-t"></div><div class="pk-foot"></div></div>`;
  const btn = host.querySelector('.pk-btn'),
    pop = host.querySelector('.pk-pop'),
    body = host.querySelector('.pk-body'),
    foot = host.querySelector('.pk-foot');
  let o = { groups: [] };
  const opts = () => [...body.querySelectorAll('[role=option]')];
  const items = () => o.groups.flatMap(g => g.items);
  const render = () => {
    host.querySelector('.pk-title').textContent = o.caption || '';
    host.querySelector('.pk-x').setAttribute('aria-label', o.closeLabel || 'Close');
    body.classList.toggle('pk-grid', !!o.cols);
    body.style.setProperty('--cols', o.cols || 1);
    const one = (it, i) =>
      `<div role="option" id="${id}-${i}" tabindex="-1" class="pk-opt" data-v="${esc(it.v)}" aria-selected="${String(it.v) === String(o.sel)}"${it.dis ? ' aria-disabled="true"' : ''}>${it.html != null ? it.html : `<span class="pk-l">${esc(it.text)}</span>`}${icon('check')}</div>`;
    let i = 0;
    body.innerHTML = o.groups
      .filter(g => g.items.length)
      .map((g, k) =>
        g.title
          ? `<div role="group" class="pk-grp" aria-labelledby="${id}-g${k}"><div class="pk-gh" id="${id}-g${k}">${esc(g.title)}</div><div class="pk-items">${g.items.map(it => one(it, i++)).join('')}</div></div>`
          : `<div class="pk-items">${g.items.map(it => one(it, i++)).join('')}</div>`,
      )
      .join('');
    foot.innerHTML = o.foot || '';
    foot.hidden = !o.foot;
  };
  const P = popover(btn, pop, host, {
    anchor: true,
    onOpen: () => {
      typed = '';
      render();
    },
    focus: () => {
      const it = opts();
      return it.find(x => x.getAttribute('aria-selected') === 'true') || it[0];
    },
  });
  btn.setAttribute('aria-haspopup', 'listbox');
  let typed = '',
    typedAt = 0;
  const pick = li => {
    if (!li || li.getAttribute('aria-disabled') === 'true') return;
    const v = items()[opts().indexOf(li)];
    P.close();
    if (v && (o.always || String(v.v) !== String(o.sel)) && o.onSelect) o.onSelect(v.v);
  };
  body.addEventListener('click', e => pick(e.target.closest('[role=option]')));
  body.addEventListener('keydown', e => {
    const it = opts(),
      i = it.indexOf(document.activeElement),
      c = o.cols || 1,
      k = e.key,
      go = j => {
        e.preventDefault();
        const el = it[Math.max(0, Math.min(it.length - 1, j))];
        if (pop.classList.contains('at')) {
          el.focus({ preventScroll: true });
          showIn(pop, el);
        } else {
          el.focus();
          el.scrollIntoView({ block: 'nearest' });
        }
      };
    if (k === 'ArrowDown') go(i + c);
    else if (k === 'ArrowUp') go(i - c);
    else if (k === 'ArrowRight') go(o.cols ? i + 1 : i);
    else if (k === 'ArrowLeft') go(o.cols ? i - 1 : i);
    else if (k === 'Home' || k === 'PageUp') go(0);
    else if (k === 'End' || k === 'PageDown') go(it.length - 1);
    else if (k === 'Enter' || k === ' ') {
      e.preventDefault();
      if (i >= 0) pick(it[i]);
    } else if (k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const now = Date.now();
      typed = now - typedAt < 700 ? typed + k.toLowerCase() : k.toLowerCase();
      typedAt = now;
      const one = [...typed].every(ch => ch === typed[0]),
        q = one ? typed[0] : typed,
        txt = li => (items()[it.indexOf(li)].text || li.textContent).trim().toLowerCase(),
        from = one ? i + 1 : Math.max(0, i);
      const hit = it
        .slice(from)
        .concat(it.slice(0, from))
        .find(li => txt(li).startsWith(q));
      if (hit) go(it.indexOf(hit));
    }
  });
  return {
    btn,
    pop,
    open: P.open,
    close: P.close,
    isOpen: P.isOpen,
    update(n) {
      o = n;
      host.querySelector('.pk-cap').textContent = o.caption || '';
      const v = host.querySelector('.pk-val'),
        all = [o.value].concat(o.ghosts || []);
      v.innerHTML = all
        .map((t, i) => `<span${i ? ' class="pk-ghost" aria-hidden="true"' : ''}>${esc(t)}</span>`)
        .join('');
      btn.setAttribute('aria-label', o.label || `${o.caption}: ${o.value}`);
      if (o.tip) btn.dataset.tip = o.tip;
      else delete btn.dataset.tip;
      if (P.isOpen()) {
        const f = opts().indexOf(document.activeElement);
        render();
        const it = opts();
        if (it.length && f >= 0) it[Math.min(it.length - 1, f)].focus({ preventScroll: true });
      }
    },
  };
}

// Segmented buttons: items [[value, html, tip, aria-label], ...]; on(value) is called on a click.
export function seg(id, items, curv, on) {
  const el = $(id),
    a = document.activeElement,
    had = el.contains(a) && a.matches(':focus-visible') ? a.dataset.v : null; // a keyboard keeps its place
  el.innerHTML = items
    .map(
      ([v, l, t, a]) =>
        `<button type="button" data-v="${v}" aria-pressed="${String(v) === String(curv)}"${t ? ` data-tip="${esc(t)}"` : ''}${a ? ` aria-label="${esc(a)}"` : ''}>${l}</button>`,
    )
    .join('');
  if (had != null) [...el.children].find(b => b.dataset.v === had)?.focus({ preventScroll: true });
  el.onclick = e => {
    const b = e.target.closest('button');
    if (b) on(b.dataset.v);
  };
}
// Tooltips: an element with data-tip shows it on hover; a .tip (i) button also on focus or tap. Call once.
let hideTip = () => {},
  tipMuted = false;
// tipOff(true) hides the tooltip and shows none until tipOff(false) (a drag, from its start to its end).
export function tipOff(on) {
  tipMuted = on;
  if (on) hideTip();
}
// An element with data-tip-wait shows its tooltip only after the pointer has rested on it that long (ms).
export function tooltips() {
  const box = $('tipbox');
  let tipEl = null;
  const show = el => {
    clearTimeout(wait);
    wait = null;
    const t = el.dataset.tip;
    if (!t || tipMuted) return;
    tipEl = el;
    box.textContent = t;
    box.style.display = 'block';
    const r = el.getBoundingClientRect(),
      w = box.offsetWidth,
      h = box.offsetHeight;
    let x = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), innerWidth - w - 8),
      y = r.bottom + 8;
    if (y + h > innerHeight - 8) y = Math.max(8, r.top - h - 8);
    box.style.left = x + 'px';
    box.style.top = y + 'px';
    if (el.classList.contains('tip')) el.setAttribute('aria-expanded', 'true');
  };
  let wait = null;
  const hide = () => {
    clearTimeout(wait);
    wait = null;
    box.style.display = 'none';
    if (tipEl && tipEl.classList.contains('tip')) tipEl.removeAttribute('aria-expanded');
    tipEl = null;
  };
  hideTip = hide;
  // A touch screen sends a mouseover with each tap: a tap acts, it does not show the control's tooltip (it would stay,
  // as no mouse ever leaves). Only the small i buttons (.tip) show theirs on a tap, and a touch anywhere hides one.
  let touchAt = -1e9;
  document.addEventListener(
    'pointerdown',
    e => {
      if (e.pointerType === 'mouse') return;
      touchAt = performance.now();
      if (tipEl && !e.target.closest('.tip')) hide();
    },
    { capture: true, passive: true },
  );
  document.addEventListener('mouseover', e => {
    if (performance.now() - touchAt < 1500) return;
    const el = e.target.closest('[data-tip]');
    if (el) {
      if (el === tipEl) return;
      if (el.dataset.tipWait) {
        hide();
        tipEl = el;
        wait = setTimeout(() => tipEl === el && show(el), +el.dataset.tipWait);
      } else show(el);
    } else if (tipEl && !(tipEl.classList.contains('tip') && document.activeElement === tipEl)) hide();
  });
  document.addEventListener('focusin', e => {
    const el = e.target.closest('.tip');
    if (el) show(el);
  });
  document.addEventListener('focusout', e => {
    if (e.target === tipEl) hide();
  });
  document.addEventListener('click', e => {
    const el = e.target.closest('.tip');
    if (el) {
      if (tipEl === el && box.style.display === 'block') hide();
      else show(el);
    } else if (tipEl && !e.target.closest('[data-tip]')) hide();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') hide();
  });
  window.addEventListener('scroll', hide, { passive: true });
}
