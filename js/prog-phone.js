// Neckster: Progression on a phone (brief 02B; the layouts themselves come from js/pan.js: html.cmp, .cmp-p, .cmp-l).
// Practice keeps the strip of js/prog-practice.js, with smaller chords, and adds the beats of the bar, a Chart button
// that opens the whole chart as a sheet, bar by bar, and two sheets for the less used controls, Fretboard and Sound. It is the desktop's chart, selection, player and editor: no second copy of any control. The
// same elements are placed elsewhere in the page (park), and go back when the layout changes.
// Classes on <html>: pgph (Progression on a phone), pprac (its Practice), pside (its Practice in short landscape: the
// setup and the controls in a column on the left, the chords and the neck on the right).
import { tlBars, tlSeek } from './music.js';
import { $, esc, popover } from './ui-kit.js';
import { st, rt } from './state.js';
import { L } from './i18n.js';
import { ui } from './app.js';
import { compact, refit } from './pan.js';
import { fitHeader } from './header.js';
import { pview, setView, chartName } from './prog-practice.js';
import { selectChord, beatsText, chartKeyName, closeForms } from './view-prog.js';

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
  html.classList.toggle('pside', pr && land);
  if (!pr && chart.open) openChart(false, false);
  if (!ph) for (const s of Object.values(sheets)) s.close(false);
  // portrait: the tools under the neck, near the thumb; the preset notice under them, so it never moves the neck
  parkAfter('tbar', ph && !land ? document.querySelector('.neckwrap') : null);
  const opt = pr && chart.open && chart.opts ? $('chopts') : null;
  for (const id of ['pstools', 'psavebox', 'psharebox']) parkIn(id, opt);
  if (opt) parkIn('pnote', opt);
  else parkAfter('pnote', pr ? (land ? document.querySelector('.neckwrap') : $('tbar')) : null);
  // Guide tones stays in sight on a phone, beside the Fretboard sheet its neighbours go into
  parkAfter('pguide', ph ? $('pfret') : null);
  if (html.className !== was) fitHeader(true);
}

// The heights the short landscape grid needs: the chords' (--striph), and the tools' with Play (--tbh).
if (typeof ResizeObserver === 'function') {
  const ro = new ResizeObserver(() => {
    html.style.setProperty('--striph', $('stripwrap').offsetHeight + 'px');
    html.style.setProperty('--tbh', $('tbar').offsetHeight + 'px');
    refit();
  });
  for (const id of ['stripwrap', 'tbar']) ro.observe($(id), { box: 'border-box' });
}

// ---------- The Fretboard and Sound sheets ----------
const sheet = (btn, panel) =>
  popover($(btn), $(panel), { contains: n => $(btn).contains(n) || $(panel).contains(n) }, { cls: 'open' });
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

// ---------- The chart, bar by bar ----------
// A sheet over the page. Portrait: above the bar with Play, which keeps working. Short landscape: over the neck, the
// column with Play beside it. Opening and closing it never touches playback.
const chart = { open: false, opts: false, moved: false };
export const chartOpen = () => chart.open;
export function openChart(on, focus = true) {
  if (on === chart.open) return;
  chart.open = on;
  chart.moved = false;
  if (chart.opts) showOpts(false);
  for (const s of Object.values(sheets)) s.close(false);
  html.classList.toggle('chopen', on);
  $('chsheet').hidden = !on;
  $('pchart').setAttribute('aria-expanded', String(on));
  // what is behind the sheet cannot be reached; the bar with Play, Loop, tempo and Sound can
  const keep = el => el.id === 'chsheet' || el.id === 'tipbox' || el.id === 'keys';
  for (const el of document.body.children) if (!keep(el) && el.id !== 'tbar') el.inert = on;
  for (const el of $('tbar').children) el.inert = on && el.id !== 'tbdock' && !el.contains($('psound'));
  if (on) {
    if (has('pside')) scrollTo(0, 0);
    chartUi();
    keepBar(true);
    const c = $('chbars').querySelector('[aria-current]');
    if (focus && c) c.focus({ preventScroll: true });
  } else if (focus) $('pchart').focus({ preventScroll: true });
}
// The bars, on every ui() while the sheet is open. A bar holds one button per chord that sounds in it, one under the
// other; a chord held over from an earlier bar is the same chord, marked as held.
export function chartUi() {
  if (!chart.open || !TL) return;
  const nm = chartName(),
    had = document.activeElement && document.activeElement.closest('#chbars button'),
    id = had && [had.dataset.k, had.dataset.b];
  $('chname').textContent = nm.name + (nm.mod ? ' *' : '');
  $('chmeta').textContent =
    (TL.bars === 1
      ? L('pp_len1', { m: L('bpb_chip', { n: st.bpb }) })
      : L('pp_len', { n: TL.bars, m: L('bpb_chip', { n: st.bpb }) })) +
    ' · ' +
    chartKeyName();
  $('chbars').innerHTML = tlBars(TL)
    .map(b => {
      const segs = b.segs.map(s => {
        const e = TL.events[s.k],
          beat = Math.floor(s.at + 1e-9) + 1,
          v = { n: b.n, a: beat, c: e.sym, b: beatsText(e.beats), o: e.bar };
        return `<button type="button" data-k="${s.k}" data-b="${b.n}" data-pos="${b.start + s.at}" aria-label="${esc(L(s.held ? 'ch_held_aria' : beat === 1 ? 'ch_seg' : 'ch_seg_beat', v))}">${beat > 1 ? `<span class="ch-bt">${beat}</span>` : ''}<b class="ch-sym">${esc(e.sym)}</b>${s.held ? `<small>${esc(L('ch_held'))}</small>` : ''}<span class="ch-len" style="--at:${s.at / st.bpb};--len:${s.beats / st.bpb};--bt:${1 / st.bpb}"></span></button>`;
      });
      return `<li class="ch-bar${b.segs.length > 1 ? ' multi' : ''}"><span class="ch-n" aria-hidden="true">${b.n}</span>${segs.join('')}</li>`;
    })
    .join('');
  fitBars();
  markKey = '';
  chartMark();
  if (id) {
    const b = $('chbars').querySelector(`[data-k="${id[0]}"][data-b="${id[1]}"]`);
    if (b) b.focus({ preventScroll: true });
  }
}
// Four bars a row when every chord's name fits whole, else two, else one.
function fitBars() {
  const g = $('chbars');
  for (const n of [4, 2, 1]) {
    g.style.setProperty('--cols', n);
    if (![...g.querySelectorAll('.ch-sym')].some(x => x.scrollWidth > x.clientWidth + 1)) return;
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
  const w = bar !== e.bar ? L('ch_heldin', { n: bar, o: at(e) }) : L('ch_bar', { n: at(e) });
  $('chsel').textContent = `${w} · ${e.sym} · ${beatsText(e.beats)}`;
  $('chhint').textContent = L(rt.P ? 'ch_hint_play' : 'ch_hint');
  keepBar(false);
}
// Scrolls the sheet (never the page) to the current bar: on opening, and while it plays until the player scrolls it.
function keepBar(first) {
  const c = $('chbars').querySelector('.on'),
    sc = $('chbody');
  if (!c || chart.opts || (!first && (chart.moved || !rt.P))) return;
  const r = c.closest('.ch-bar').getBoundingClientRect(),
    w = sc.getBoundingClientRect();
  if (r.top >= w.top && r.bottom <= w.bottom) return;
  sc.scrollTop += r.top - w.top - (w.height - r.height) / 2;
}
for (const ev of ['touchmove', 'wheel'])
  $('chbody').addEventListener(ev, () => (chart.moved = true), { passive: true });
if (typeof ResizeObserver === 'function')
  new ResizeObserver(() => {
    if (!chart.open) return;
    fitBars();
    if (!chart.moved) keepBar(true);
  }).observe($('chbody'));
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
// Chart options: the editor's Preset, Transpose, Beats per bar and Share, with the forms they open, instead of the bars.
function showOpts(on) {
  chart.opts = on;
  $('chopt').setAttribute('aria-expanded', String(on));
  $('chsheet').classList.toggle('opts', on);
  $('chopts').hidden = !on;
  if (!on) closeForms();
  ui();
}
$('pchart').onclick = () => openChart(true);
$('chdone').onclick = () => openChart(false);
$('chopt').onclick = () => {
  showOpts(!chart.opts);
  if (!chart.opts) keepBar(true);
};
$('chedit').onclick = () => {
  openChart(false, false);
  setView('edit');
};
