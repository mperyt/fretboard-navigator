// Neckster: Progression on a phone (brief 02B; the layouts themselves come from js/pan.js: html.cmp, .cmp-p, .cmp-l).
// One row under the header, the same in Practice and Edit: the chart's name (its presets) and the Practice / Edit switch.
// Practice keeps the strip of js/prog-practice.js, with smaller chords; under it the number of bars, a button that opens
// the bar overview (in place of the strip up to four bars, else a sheet), the position and the beats of the bar. Two
// popups hold the less used controls, Fretboard and Sound. It is the desktop's chart, selection, player and editor: no
// second copy of any control. The same elements are placed elsewhere in the page (park), and go back when the layout
// changes.
// Classes on <html>: pgph (Progression on a phone), pprac (its Practice), pside (short landscape: the setup and the
// controls in a column on the left, the chords and the neck on the right), chopen (the overview as a sheet), chin (the
// overview in place of the strip).
import { tlBars, tlSeek } from './music.js';
import { $, esc, popover } from './ui-kit.js';
import { st, rt } from './state.js';
import { L } from './i18n.js';
import { ui } from './app.js';
import { compact, refit } from './pan.js';
import { fitHeader } from './header.js';
import { pview, chartName, nameUi, markPractice, stripBack } from './prog-practice.js';
import { selectChord, beatsText, chartKeyName } from './view-prog.js';

const html = document.documentElement,
  has = c => html.classList.contains(c);
export const progPhone = () => has('pgph');

// ---------- Where the shared controls sit ----------
// Moves element el with put(el) (which does nothing when it is there already), or back to its own place when put is
// null. The focus follows it.
const homes = new Map();
function park(el, there, put) {
  if (put ? there(el) : !homes.has(el)) return;
  const f = el.contains(document.activeElement) ? document.activeElement : null;
  if (put) {
    if (!homes.has(el)) {
      const mark = document.createComment(el.id);
      el.before(mark);
      homes.set(el, mark);
    }
    put(el);
  } else {
    homes.get(el).replaceWith(el);
    homes.delete(el);
  }
  if (f && document.activeElement !== f) f.focus({ preventScroll: true });
}
const parkIn = (id, host) => park($(id), el => el.parentNode === host, host && (el => host.append(el)));
const parkAfter = (id, ref) => park($(id), el => ref.nextElementSibling === el, ref && (el => ref.after(el)));
// Called on every ui() and on a new layout: the classes, then the places.
export function arrange() {
  const ph = compact() && st.view === 'prog',
    pr = ph && pview() === 'practice',
    land = has('cmp-l'),
    was = html.className;
  html.classList.toggle('pgph', ph);
  html.classList.toggle('pprac', pr);
  html.classList.toggle('pside', ph && land);
  if (!pr && chart.open) openChart(false, false);
  if (!ph) for (const s of Object.values(sheets)) s.close(false);
  // portrait: the tools under the neck, near the thumb; the preset notice under them, so it never moves the neck
  // (with Smooth transitions the grips to play now and next stay between the neck and the tools)
  const grips = ph && !land && st.pvoice === 'flow';
  parkAfter('shapeinfo', grips ? document.querySelector('.neckwrap') : null);
  parkAfter('tbar', ph && !land ? (grips ? $('shapeinfo') : document.querySelector('.neckwrap')) : null);
  parkAfter('pnote', pr ? (land ? document.querySelector('.neckwrap') : $('tbar')) : null);
  // the name row, in both modes: the name, then the switch; the position and Follow go beside the number of bars
  park($('pppick'), el => el.nextElementSibling === $('pmsw'), ph && (el => $('pmsw').before(el)));
  parkAfter('pppos', ph ? $('pchart') : null);
  parkAfter('ppfollow', ph ? $('pppos') : null);
  if (html.className === was) return;
  fitHeader(true);
  // a window made narrow or wide, without a ui(): the texts that differ
  nameUi();
  markPractice();
  infoUi();
}

// The heights the short landscape grid needs: the chords' (--striph), the tools' with Play (--tbh), the header's (--hdh).
if (typeof ResizeObserver === 'function') {
  const ro = new ResizeObserver(() => {
    html.style.setProperty('--striph', $('stripwrap').offsetHeight + 'px');
    html.style.setProperty('--tbh', $('tbar').offsetHeight + 'px');
    html.style.setProperty('--hdh', $('hd').offsetHeight + 'px');
    refit();
  });
  for (const id of ['stripwrap', 'tbar', 'hd', 'shapeinfo']) ro.observe($(id), { box: 'border-box' });
}

// ---------- The Fretboard and Sound popups ----------
// Each opens at its button (Maciej, 23 Dec 2026), as the menus do.
const sheet = (btn, panel) =>
  popover(
    $(btn),
    $(panel),
    { contains: n => $(btn).contains(n) || $(panel).contains(n) },
    { cls: 'open', anchor: true },
  );
const sheets = { pfret: sheet('pfretbtn', 'pfret'), psound: sheet('psoundbtn', 'psound') };

// ---------- The beats of the bar, and where playback is ----------
// The chords themselves are the strip of js/prog-practice.js, the same as on a desktop.
let TL = null,
  now = null, // what sounds: {k, bar, beat}; null when stopped or in the count-in
  shown = '';
const at = e => (e.beat === 1 ? String(e.bar) : e.bar + '.' + e.beat);
// Called by markPractice(): tl the timeline, cur the chord playing or selected (-1 in the count-in).
export function phoneMark(tl, cur) {
  TL = tl;
  if (!TL) return;
  const e = TL.events[cur];
  if (!rt.P || !e) now = null;
  else if (!now || now.k !== cur) now = { k: cur, bar: e.bar, beat: e.beat };
  shown = '';
  beats();
}
function beats() {
  const box = $('pbeats'),
    key = [st.bpb, now ? now.bar + '.' + now.beat : '', TL.total].join();
  if (key === shown) return;
  shown = key;
  // the last bar may be short
  const n = now ? Math.min(st.bpb, Math.ceil(TL.total - (now.bar - 1) * st.bpb - 1e-9)) : st.bpb;
  if (box.children.length !== n) box.innerHTML = '<i></i>'.repeat(n);
  [...box.children].forEach((x, i) => {
    x.className = !now || i + 1 > now.beat ? '' : i + 1 === now.beat ? 'on' : 'done';
  });
  chartMark();
}
// Every frame while it plays: a = tlAt() of the position heard. The page changes only on a new beat.
export function phoneTick(a) {
  if (!TL || (now && now.k === a.k && now.bar === a.bar && now.beat === a.beat)) return;
  now = { k: a.k, bar: a.bar, beat: a.beat };
  beats();
}

// ---------- The row under the strip ----------
// The number of bars (the overview's button), where playback is or starts, Follow, the beats. The longest texts must
// fit, so nothing moves while it plays: when they do not, first the position is shortened, then the word on Follow goes,
// then the meter, last the beats (the level, data-lv).
let infoKey = '';
export const shortPos = () => +$('ppinfo').dataset.lv > 0;
const barsText = () => (TL.bars === 1 ? L('ch_n1') : L('ch_n', { n: TL.bars }));
function infoUi() {
  if (!has('pprac')) $('pppos').style.minWidth = '';
  if (!TL || !has('pprac')) return;
  const b = $('pchart'),
    n = barsText(),
    m = L('bpb_chip', { n: st.bpb }),
    inl = chart.open && chart.inline;
  $('pchn').textContent = n;
  $('pchm').textContent = ' · ' + m;
  b.setAttribute('aria-expanded', String(chart.open));
  b.setAttribute('aria-controls', inl ? 'chbars' : 'chsheet');
  b.setAttribute('aria-label', L(inl ? 'ch_close' : 'ch_open', { n, m }));
  fitInfo();
}
function fitInfo() {
  if (!TL || !has('pprac')) return;
  const box = $('ppinfo'),
    top = document.querySelector('.ptop'),
    // short landscape with room: beside the name, so the strip and the neck get the height
    one = has('pside') && top.clientWidth >= 520,
    room = one ? top.clientWidth - $('pmsw').offsetWidth - 150 : top.clientWidth,
    key = [room, one, st.lang, TL.bars, st.bpb, $('pchart').offsetWidth].join();
  if (key === infoKey || room <= 0) return;
  const pos = $('pppos'),
    f = $('ppfollow'),
    was = [pos.textContent, f.hidden, f.getAttribute('aria-pressed')],
    at = { a: TL.bars, c: st.bpb, b: st.bpb };
  top.classList.toggle('one', one);
  box.classList.add('fit');
  f.hidden = false;
  f.setAttribute('aria-pressed', 'false');
  pos.style.minWidth = box.style.width = '';
  let lv = 0;
  for (; lv < 5; lv++) {
    box.dataset.lv = lv;
    let w = 0;
    for (const t of [
      L(lv ? 'pp_play_xs' : 'pp_play_s', at),
      L('pp_count', { a: st.bpb, b: st.bpb }),
      L('pp_from_b', at),
    ]) {
      pos.textContent = t;
      w = Math.max(w, pos.offsetWidth);
    }
    pos.style.minWidth = Math.ceil(w) + 'px';
    if (box.offsetWidth <= room) break;
  }
  box.dataset.lv = Math.min(lv, 4);
  // the beats take what is left, up to the four short dashes of the drawing
  $('pbeats').style.width = Math.max(48, Math.min(one ? 90 : 120, 48 + room - box.offsetWidth)) + 'px';
  // beside the name it keeps its width whether Follow shows or not
  if (one) box.style.width = box.offsetWidth + (lv < 4 ? $('pbeats').style.width.slice(0, -2) - 48 : 0) + 'px';
  box.classList.remove('fit');
  pos.textContent = was[0];
  f.hidden = was[1];
  f.setAttribute('aria-pressed', was[2]);
  infoKey = [room, one, st.lang, TL.bars, st.bpb, $('pchart').offsetWidth].join();
}

// ---------- The bar overview ----------
// Opened by the number of bars. Up to INLINE bars it takes the strip's place, in one row, and the same button closes
// it; more bars, or a short chart whose names or chords would not fit in that row, open as a sheet over the page.
// Portrait: above the bar with Play, which keeps working. Short landscape: over the neck, the column with Play beside
// it. Opening and closing it never touches playback.
const INLINE = 4;
const chart = { open: false, inline: false, moved: false, key: '', sel: 0, x: 0 };
const chartIs = () => JSON.stringify([st.chips, st.bpb, st.psel]);
export const chartOpen = () => chart.open;
export function openChart(on, focus = true) {
  if (on === chart.open || (on && !TL)) return;
  chart.open = on;
  chart.moved = false;
  for (const s of Object.values(sheets)) s.close(false);
  if (on) {
    chart.key = chartIs();
    chart.sel = rt.progSel;
    chart.x = $('ppscroll').scrollLeft;
    setInline(TL.bars <= INLINE);
    chartUi();
    if (chart.inline && !fitInline()) {
      setInline(false);
      fitBars();
    }
  } else if (chart.inline) setInline(false);
  const sheet = on && !chart.inline;
  html.classList.toggle('chopen', sheet);
  $('chsheet').hidden = !sheet;
  infoUi();
  // what is behind the sheet cannot be reached; the bar with Play, Loop, tempo and Sound can
  const keep = el => el.id === 'chsheet' || el.id === 'tipbox' || el.id === 'keys';
  for (const el of document.body.children) if (!keep(el) && el.id !== 'tbar') el.inert = sheet;
  for (const el of $('tbar').children) el.inert = sheet && el.id !== 'tbdock' && !el.contains($('psound'));
  if (sheet) {
    if (has('pside')) scrollTo(0, 0);
    fitBars();
    keepBar(true);
    const c = $('chbars').querySelector('[aria-current]');
    if (focus && c) c.focus({ preventScroll: true });
  } else if (!on) {
    stripBack(chart.x, chart.sel !== rt.progSel);
    if (focus) $('pchart').focus({ preventScroll: true });
  }
}
// The bars in the strip's place (they are the sheet's own, moved there).
function setInline(on) {
  chart.inline = on;
  parkAfter('chbars', on ? $('ppscroll') : null);
  $('chbars').classList.remove('across');
  html.classList.toggle('chin', on);
}
// One row that reads well: every name whole, every chord 44 px wide. The chords of a bar side by side when they fit,
// else one under the other when that leaves the neck its height (not in short landscape).
function fitInline() {
  const g = $('chbars'),
    multi = !!g.querySelector('.multi');
  chart.w = g.clientWidth;
  g.style.setProperty('--cols', TL.bars);
  for (const across of [true, false]) {
    g.classList.toggle('across', across);
    if (cut() || [...g.querySelectorAll('button')].some(b => b.offsetWidth < 43.5)) continue;
    if (across || !multi || (!has('cmp-l') && g.offsetHeight <= innerHeight * 0.25)) return true;
  }
  return false;
}
// The bars, on every ui() while the overview is open. A bar holds one button per chord that sounds in it, one under the
// other; a chord held over from an earlier bar is the same chord, marked as held.
export function chartUi() {
  infoUi();
  if (!chart.open || !TL) return;
  // another chart (a preset, a link): its overview is asked for again
  if (chart.key !== chartIs()) return openChart(false, false);
  const nm = chartName(),
    had = document.activeElement && document.activeElement.closest('#chbars button'),
    id = had && [had.dataset.k, had.dataset.b];
  $('chname').textContent = nm.name + (nm.mod ? ' *' : '');
  $('chmeta').textContent = [barsText(), L('bpb_chip', { n: st.bpb }), chartKeyName()].join(' · ');
  $('chbars').innerHTML = tlBars(TL)
    .map(b => {
      const segs = b.segs.map(s => {
        const e = TL.events[s.k],
          beat = Math.floor(s.at + 1e-9) + 1,
          v = { n: b.n, a: beat, c: e.sym, b: beatsText(e.beats), o: e.bar };
        return `<button type="button" data-k="${s.k}" data-b="${b.n}" data-pos="${b.start + s.at}" aria-label="${esc(L(s.held ? 'ch_held_aria' : beat === 1 ? 'ch_seg' : 'ch_seg_beat', v))}"><span class="ch-n">${beat > 1 ? b.n + '.' + beat : b.n}</span><b class="ch-sym">${esc(e.sym)}</b>${s.held ? `<small>${esc(L('ch_held'))}</small>` : ''}<span class="ch-len" style="--at:${s.at / st.bpb};--to:${(s.at + s.beats) / st.bpb};--end:${b.beats / st.bpb};--bt:${1 / st.bpb}"></span></button>`;
      });
      return `<li class="ch-bar${b.segs.length > 1 ? ' multi' : ''}">${segs.join('')}</li>`;
    })
    .join('');
  if (chart.inline) fitInline();
  else fitBars();
  markKey = '';
  chartMark();
  if (id) {
    const b = $('chbars').querySelector(`[data-k="${id[0]}"][data-b="${id[1]}"]`);
    if (b) b.focus({ preventScroll: true });
  }
}
const cut = () => [...$('chbars').querySelectorAll('.ch-sym')].some(x => x.scrollWidth > x.clientWidth + 1);
// The sheet: four bars a row when every chord's name fits whole, else two, else one.
function fitBars() {
  const g = $('chbars');
  for (const n of [4, 2, 1]) {
    g.style.setProperty('--cols', n);
    if (!cut()) return;
  }
}
// The bar playing, or the chord selected where it starts; and the line that says it.
let markKey = '';
function chartMark() {
  if (!chart.open || !TL) return;
  const k = now ? now.k : rt.P ? rt.P.first : Math.min(rt.progSel, TL.events.length - 1),
    e = TL.events[k],
    bar = now ? now.bar : e.bar,
    key = [k, bar, !!rt.P].join();
  if (key === markKey) return;
  markKey = key;
  $('chbars')
    .querySelectorAll('button')
    .forEach(b => {
      const on = +b.dataset.k === k && +b.dataset.b === bar;
      b.classList.toggle('on', on);
      if (on) b.setAttribute('aria-current', 'true');
      else b.removeAttribute('aria-current');
    });
  const w = bar !== e.bar ? L('ch_heldin', { n: bar, o: at(e) }) : L('ch_bar', { n: e.bar, b: e.beat });
  $('chsel').textContent = `${w} · ${e.sym} · ${beatsText(e.beats)}`;
  $('chhint').textContent = L(rt.P ? 'ch_hint_play' : 'ch_hint');
  keepBar(false);
}
// Scrolls the sheet (never the page) to the current bar: on opening, and while it plays until the player scrolls it.
function keepBar(first) {
  const c = $('chbars').querySelector('.on'),
    sc = $('chbody');
  if (!c || chart.inline || (!first && (chart.moved || !rt.P))) return;
  const r = c.closest('.ch-bar').getBoundingClientRect(),
    w = sc.getBoundingClientRect();
  if (r.top >= w.top && r.bottom <= w.bottom) return;
  sc.scrollTop += r.top - w.top - (w.height - r.height) / 2;
}
for (const ev of ['touchmove', 'wheel'])
  $('chbody').addEventListener(ev, () => (chart.moved = true), { passive: true });
if (typeof ResizeObserver === 'function')
  new ResizeObserver(() => {
    if (!chart.open || chart.inline) return;
    fitBars();
    if (!chart.moved) keepBar(true);
  }).observe($('chbody'));
// The width of the name row, or the fonts, changed: the row under the strip, and a row of bars that must still fit
// (else the strip is back).
if (typeof ResizeObserver === 'function') {
  const ro = new ResizeObserver(() => {
    fitInfo();
    if (TL && chart.open && chart.inline && $('chbars').clientWidth !== chart.w && !fitInline())
      openChart(false, false);
  });
  ro.observe(document.querySelector('.ptop'));
  ro.observe($('pchart'));
}
if (document.fonts)
  document.fonts.addEventListener('loadingdone', () => {
    infoKey = '';
    fitInfo();
  });
// A bar: the chord that holds this place in the chart, from where it really starts (tlSeek: Play never starts inside a
// chord). Nothing while it plays.
$('chbars').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b || rt.P) return;
  const s = tlSeek(TL, +b.dataset.pos + 1e-6);
  if (!s) return;
  selectChord(s.k, e.detail < 2);
  chartMark();
});
$('pchart').onclick = () => openChart(!chart.open);
$('chdone').onclick = () => openChart(false);
