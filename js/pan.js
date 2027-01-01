// Neckster: the neck on a phone (brief 02A). Which layout the window gets (html.cmp: a phone; .cmp-p narrow,
// under 600 px wide; .cmp-l short landscape, 600 to 959 px wide and at most 500 px high), how wide the neck is drawn
// there, and where the neck, which then scrolls sideways, is shown:
// - one transform from the neck's SVG units to pixels (GEO, noteX, boxL, boxR: drawNeck and the box ears use them);
// - a fret anchor of its own per view (pan), kept through redraws, relabelling, chord changes, panels and rotation,
//   and set again only on explicit navigation, by each view's policy (plan): Neck map centres the box (or both boxes
//   when they fit, else box 1, with Show box 1 and Show box 2 jumps); One string keeps its frets when the string
//   changes; Diagonal run fits the route, else starts at its first note with room ahead (Back to start returns
//   there), and a new box shape is only brought into view;
// - following the note being heard (Follow, One string and Diagonal run): only near an edge, a group of frets at a
//   time, with room in the direction of travel; a sideways pan by the player while it plays holds it until Follow is
//   pressed again (or Play starts again).
// On a desktop the whole neck fits and nothing here moves it. The sideways pan, the page's vertical scroll and
// pinch zoom are the browser's own; a tap on a note is a click, which the browser does not send after a pan.
import { model, cagedWindows, boxPair, seqFor, startOpts } from './music.js';
import { $ } from './ui-kit.js';
import { st, rt, save } from './state.js';
import { L } from './i18n.js';
import { boxOn } from './box.js';
import { fitHeader } from './header.js';
import { arrange } from './prog-phone.js';
import { flowRoute } from './neck.js';

// The neck's drawing, in SVG units: width, height, the nut's x, a fret's width, the first string's y, the spacing.
export const GEO = { W: 1240, H: 240, NUT: 70, FW: 52, Y0: 30, SP: 30 };
// x of a note's centre on fret f (open strings in front of the nut), and of a box's left and right edges.
export const noteX = f => (f === 0 ? GEO.NUT - 24 : GEO.NUT + (f - 0.5) * GEO.FW);
export const boxL = f => (f === 0 ? GEO.NUT - 46 : GEO.NUT + (f - 1) * GEO.FW);
export const boxR = f => GEO.NUT + f * GEO.FW;

const html = document.documentElement;
let LAY = ''; // '', 'p' or 'l'
export const compact = () => !!LAY;
// The layout for the window's width and usable height (not whether it has a touch screen).
export function layout() {
  const w = html.clientWidth || innerWidth,
    h = innerHeight,
    k = w < 600 ? 'p' : w <= 959 && h <= 500 ? 'l' : '';
  if (k === LAY && html.classList.contains('lay')) return k;
  LAY = k;
  html.classList.add('lay');
  html.classList.toggle('cmp', !!k);
  html.classList.toggle('cmp-p', k === 'p');
  html.classList.toggle('cmp-l', k === 'l');
  arrange();
  fitHeader(true);
  return k;
}

// Progression in short landscape: the controls in a column beside the neck (js/prog-phone.js).
const side = () => html.classList.contains('pside');
const wrap = () => $('neck').closest('.neckwrap');
// The transform now: k pixels per SVG unit, off: where the SVG's x = 0 is in the scrolled content, cw: the visible width.
function G() {
  const w = wrap(),
    r = $('neck').getBoundingClientRect(),
    wr = w.getBoundingClientRect();
  return {
    w,
    k: r.width / GEO.W,
    off: r.left - wr.left + w.scrollLeft,
    cw: w.clientWidth,
    over: w.scrollWidth > w.clientWidth + 1,
  };
}
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// The neck's drawn width (CSS --neckw): a phone 1100 px (a fret about 46 px, so the notes stay readable); short
// landscape as wide as the height under the toolbar allows (the toolbar counted as two rows at least), 640 to 1000
// px, so all six strings and the fret numbers show with the toolbar; else the stylesheet's 900 px minimum. In short
// landscape the header may then sit above the window: the page is scrolled to the toolbar (fitLand), the header a
// short scroll up (Safari on an iPhone leaves about 280 px with its bars and tabs). Measured again only when the
// width changes at once; a change of height alone (the browser's bars, a short landscape) once it has settled
// (settle(), below), so the neck does not chase the bars while they move.
let sizedW = '',
  sizedPx = -1;
// The height of the line of grips under the neck (Smooth transitions), kept in view with it.
const gripRow = () => (st.view === 'prog' && st.pvoice === 'flow' ? $('shapeinfo').offsetHeight : 0);
function sizeNeck(force) {
  const w = wrap(),
    cw = html.clientWidth;
  if (cw + (side() ? 's' : '') === sizedW && !force) return false;
  sizedW = cw + (side() ? 's' : '');
  let px = 0;
  if (LAY === 'p') px = 1100;
  else if (side()) {
    // only the chords are above it: up to a desktop's size
    const under = w.getBoundingClientRect().top - $('hd').getBoundingClientRect().top + 10;
    px = Math.round(Math.max(640, Math.min(GEO.W, ((innerHeight - under - gripRow()) * GEO.W) / GEO.H)));
  } else if (LAY === 'l') {
    const tb = $('tbar').getBoundingClientRect(),
      under = Math.max(w.getBoundingClientRect().top - tb.top, 112) + 6,
      avail = innerHeight - under;
    px = Math.round(Math.max(640, Math.min(1000, (avail * GEO.W) / GEO.H)));
  }
  w.style.setProperty('--neckw', px ? px + 'px' : '');
  const was = sizedPx;
  sizedPx = px;
  return !force || px !== was;
}
// Someone is typing, choosing in a list or reading a dialog: the page is not moved under them.
function busy() {
  const a = document.activeElement;
  if (a && a.matches('input:not([type=range]), textarea, select, [contenteditable]:not([contenteditable=false])'))
    return true;
  return !!document.querySelector('[aria-expanded=true][aria-haspopup], dialog[open]');
}
// Short landscape: when the neck would end below the window, scroll the page so the toolbar is at its top. Never
// while someone types or chooses (busy), nor when the player has moved the page since (only on a new layout).
let ourScroll = 0,
  paged = false; // the player scrolled the page since the last new layout
function fitLand() {
  // nor in Progression's editor, which is above the neck
  if (LAY !== 'l' || busy() || (st.view === 'prog' && !html.classList.contains('pprac'))) return;
  const n = $('neck').getBoundingClientRect(),
    first = side() ? $('hd') : $('tbar');
  // also when a rotation left the toolbar partly above the window; not when the player reads further down the page
  if (n.bottom <= innerHeight && (first.getBoundingClientRect().top >= 0 || n.bottom <= 0)) return;
  ourScroll = performance.now() + 300;
  scrollTo({ top: Math.max(0, first.getBoundingClientRect().top + scrollY - 4), behavior: 'auto' });
}
let hand = 0, // until when a scroll of the page counts as the player's own (not the browser's, on a rotation)
  goal = null; // what is kept in view while it plays or a root is picked (aim(), below)
for (const ev of ['touchmove', 'wheel', 'keydown', 'mousedown'])
  addEventListener(ev, () => (hand = performance.now() + 1500), { passive: true, capture: true });
addEventListener(
  'scroll',
  () => {
    const now = performance.now();
    if (now <= ourScroll) return;
    paged = true;
    if (now < hand) goal = null; // the player looks elsewhere on the page: it stays there
  },
  { passive: true },
);

// Where each view's neck is: the SVG x at the middle of the visible part, and the policy key it was set for.
const pan = {},
  keys = {},
  subs = {};
let view = null,
  intent = 0, // until when a scroll counts as the player's own pan (after a touch, a press or the wheel on the neck)
  held = false; // the player panned while it played: following waits for Follow (or the next Play)

// keep: the view's remembered middle stays as it was (a rotation that shows the whole neck must not lose it)
function scrollToPx(left, smooth, keep) {
  const g = G(),
    x = Math.max(0, Math.min(left, g.w.scrollWidth - g.cw));
  intent = 0;
  g.w.scrollTo({ left: x, behavior: smooth && !reduced() ? 'smooth' : 'auto' });
  if (!keep) pan[st.view] = (x + g.cw / 2 - g.off) / g.k;
}
const centreOn = (x, keep) => {
  const g = G();
  scrollToPx(g.off + x * g.k - g.cw / 2, false, keep);
};
const fits = (a, b, g = G()) => (b - a) * g.k <= g.cw - 16;
// Shows SVG range [a, b]: centred when it fits; else from its start (lead 1, a run going up the neck) or its end
// (lead -1), with a little room.
function frame(a, b, lead = 1) {
  const g = G(),
    pad = GEO.FW * 0.6 * g.k;
  if (fits(a, b, g)) return centreOn((a + b) / 2);
  scrollToPx(lead > 0 ? g.off + a * g.k - pad : g.off + b * g.k + pad - g.cw);
}
// Brings [a, b] into view only when part of it is hidden.
function reveal(a, b) {
  const g = G(),
    l = g.off + a * g.k,
    r = g.off + b * g.k;
  if (l >= g.w.scrollLeft && r <= g.w.scrollLeft + g.cw) return;
  frame(a, b);
}
const span = N => {
  const f = N.map(n => n[1]);
  return [noteX(Math.min(...f)) - GEO.FW / 2, noteX(Math.max(...f)) + GEO.FW / 2];
};
const winX = w => [boxL(w.lo), boxR(w.hi)];
// The boxes shown: {one: [a, b] of box 1, two: of box 2 or null, all: their union}.
function boxes(m) {
  if (!boxOn(st)) return null;
  const P = boxPair(st, m),
    W = cagedWindows(st.t, st.sc);
  if (!W[P.i]) return null;
  const one = winX(W[P.i]),
    two = P.j != null && W[P.j] ? winX(W[P.j]) : null;
  return { one, two, all: two ? [Math.min(one[0], two[0]), Math.max(one[1], two[1])] : one };
}
// Each view's policy: key (what counts as explicit navigation), go (where it puts the neck then), and in Diagonal
// run sub/subgo for a new box shape (brought into view, the route stays where it is).
function plan(m) {
  const v = st.view,
    B = boxes(m),
    bk = B ? B.all.join() + '|' + (B.two ? 2 : 1) : 'off';
  // Smooth transitions, box off: the grip the route starts on is brought into view when it changes
  const R = B ? null : flowRoute(st);
  if (R && R.first >= 0) {
    return { key: 'flow' + R.grips[R.first].tab, go: showGrip };
  }
  if (v === 'map' || v === 'prog') return { key: bk, go: B ? () => showBoxes(B) : null };
  if (v === 'run') {
    if (rt.picking) return { key: 'pick', go: () => framePick() };
    return {
      key: [st.t, st.sc, st.rdir, st.start, st.rstyle, st.b3, st.b3dn, st.nps].join(),
      go: () => frameRun(m),
      sub: bk,
      subgo: B ? () => reveal(...B.all) : null,
    };
  }
  return { key: '', go: null };
}
// Smooth transitions: the grip to play now (the chord selected or playing), or the first one.
function gripNow() {
  const F = rt.shapes && rt.shapes.flow;
  return F && F.route.first >= 0 ? F.route.grips[F.i] || F.route.grips[F.route.first] : null;
}
// Brings it into view, with the whole route when that fits, so that no later grip is cut off.
function showGrip() {
  const g = gripNow();
  if (!g) return;
  const all = span(rt.shapes.flow.route.grips.flatMap(x => (x ? x.n : [])));
  reveal(...(fits(...all) ? all : span(g.n)));
}
// The same, only when one of its notes is out of view: after a new window size and on Play.
function findGrip() {
  const n = gripNow(),
    g = G();
  if (!n || !g.over) return;
  const [a, b] = span(n.n).map(x => g.off + x * g.k - g.w.scrollLeft);
  if (a < 0 || b > g.cw) showGrip();
}
function showBoxes(B) {
  if (fits(...B.all)) frame(...B.all);
  else frame(...B.one);
}
function frameRun(m) {
  const q = seqFor(st, m);
  if (!q.length) return;
  const [a, b] = span(q),
    down = st.rdir === 'down';
  if (fits(a, b)) return frame(a, b);
  // the first note near the edge it starts from, the rest of the window ahead of it
  const g = G(),
    x = g.off + noteX(q[0][1]) * g.k,
    room = GEO.FW * 1.1 * g.k;
  scrollToPx(down ? x + room - g.cw : x - room);
}
function framePick() {
  const o = startOpts(st);
  if (!o.length) return;
  const [a, b] = span(o),
    cur = o[Math.min(st.start, o.length - 1)];
  if (fits(a, b)) frame(a, b);
  else reveal(noteX(cur[1]) - GEO.FW, noteX(cur[1]) + GEO.FW);
}
// Portrait: the bar at the bottom (Play, tempo) covers the page under it. Its height (it may wrap) is the page's
// bottom padding (--dockh), and in pick mode the strings are brought above it, the pick bar kept in view.
function dockTop() {
  const d = $('tbdock');
  return LAY === 'p' && html.classList.contains('docked') && d.getClientRects().length
    ? d.getBoundingClientRect().top
    : innerHeight; // fixed: no offsetParent
}
// Scrolls the page by whole pixels, always enough (a fraction would be cut off).
function scrollPage(by) {
  if (!by) return;
  ourScroll = performance.now() + 300;
  scrollBy({ top: by > 0 ? Math.ceil(by) : Math.floor(by), behavior: 'auto' });
}
function clearDock() {
  const d = dockTop() - 8, // a clear gap above the bar
    wr = wrap().getBoundingClientRect(),
    n = $('neck').getBoundingClientRect();
  // the root to pick (its whole ring) that needs the least scroll, among those in view across
  let need = Infinity;
  for (const g of $('neck').querySelectorAll('g[data-pick]')) {
    const r = g.getBoundingClientRect(), // without the ring's line, half of which is drawn outside
      line = (parseFloat(getComputedStyle(g.querySelector('.pickring')).strokeWidth) / 2) * (n.width / GEO.W);
    if (r.left < wr.left || r.right > wr.right) continue;
    need = Math.min(need, r.bottom + line - d);
  }
  if (need === Infinity) need = n.top + ((GEO.Y0 + 5 * GEO.SP + 18) / GEO.H) * n.height - d; // none: the low E string
  // the whole ring above the bar comes first; the pick bar above may then go partly out of view
  if (need > 0) scrollPage(need);
}
// Play and Back to start on a phone: the whole neck with its fret numbers between the window's top and the bar at the
// bottom, with the least scroll; when the room is too low, the strings and numbers without the margins, else the
// string of the note n (tight: the page then follows the note from string to string).
let tight = false;
function showNeck(n) {
  const d = dockTop(),
    r = $('neck').getBoundingClientRect(),
    y = u => r.top + (u / GEO.H) * r.height,
    str = GEO.Y0 + n[0] * GEO.SP,
    all = [
      [0, GEO.H],
      [GEO.Y0 - 18, GEO.Y0 + 5 * GEO.SP + 46],
      [str - 20, str + 20],
    ],
    k = all.findIndex(([a, b]) => y(b) - y(a) <= d),
    [a, b] = all[k < 0 ? 2 : k];
  tight = k !== 0 && k !== 1;
  if (y(b) > d) scrollPage(y(b) - d);
  else if (y(a) < 0) scrollPage(y(a));
}
const showPlayed = () => rt.playing && rt.R && showNeck(rt.cur || rt.R.steps[0].n);
// Brings f's part of the neck into view once the page is laid out, and again when the layout changes by itself (the
// bar wraps, the fonts arrive, a rotation) as long as it plays or picks and the player has not moved the page.
function aim(f) {
  goal = f;
  requestAnimationFrame(() => requestAnimationFrame(reaim));
}
function reaim() {
  if (!goal || !compact() || busy() || document.querySelector('.sums [aria-expanded=true]')) return;
  goal();
  if (!rt.playing && !rt.picking && !rt.P) goal = null;
}
if (typeof ResizeObserver === 'function')
  new ResizeObserver(() => {
    html.style.setProperty('--dockh', $('tbdock').offsetHeight + 'px');
    reaim();
    restGrips();
  }).observe($('tbdock'));
if (document.fonts) document.fonts.addEventListener('loadingdone', () => requestAnimationFrame(reaim));
// Portrait, Practice with Smooth transitions, stopped: when the bar at the bottom would cover the grips to play now
// and next (a low window), the page moves up just enough, the chords still in view. Not once the player has scrolled
// it, nor over an open list. Looked at again after every ui() and tap, and when a height or the window changes.
let resting = false;
function restGrips() {
  const on = LAY === 'p' && html.classList.contains('pprac') && gripRow() > 0;
  if (on && !resting) paged = false; // just turned on
  resting = on;
  if (!on || rt.P || paged || busy() || document.querySelector('.sums [aria-expanded=true]')) return;
  const low = $('shapeinfo').getBoundingClientRect().bottom - dockTop();
  if (low > 0) scrollPage(Math.min(low, Math.max(0, $('stripwrap').getBoundingClientRect().top)));
}
addEventListener('click', () => LAY === 'p' && requestAnimationFrame(restGrips));

// After every ui(): the neck's size, then where it is (see plan), then the buttons that depend on it.
export function anchor() {
  if (sizeNeck()) fitLand();
  const v = st.view,
    m = model(st),
    p = plan(m),
    first = view !== v,
    changed = p.key !== keys[v],
    subChanged = p.sub !== subs[v],
    g = G();
  view = v;
  keys[v] = p.key;
  subs[v] = p.sub;
  if (g.over) {
    if (changed && p.go) p.go();
    else if (first) pan[v] != null ? centreOn(pan[v], true) : scrollToPx(0);
    else if (subChanged && p.subgo) p.subgo();
  } else if (changed && p.go) delete pan[v]; // the whole neck shows: a narrower window then starts from the new place
  requestAnimationFrame(restGrips);
  wideUi(m);
}
// Rotation or a new window size: the layout, the neck's width, and each view's region kept. A new width is a new
// layout (rotation): measured at once. A new height alone (the browser's bars, a split view) is measured once it
// has settled; the page then moves to the neck only if the player has not moved it since the last new layout.
let lastW = -1,
  lastH = -1,
  settleT = 0;
function resized() {
  layout();
  const wNew = innerWidth !== lastW,
    hNew = innerHeight !== lastH;
  lastW = innerWidth;
  lastH = innerHeight;
  if (wNew) paged = false;
  if (sizeNeck()) fitLand();
  // a field being typed in stays in view (the new layout may have moved it)
  const a = document.activeElement;
  if (a && a.matches('input:not([type=range]), textarea')) a.scrollIntoView({ block: 'nearest' });
  else if (hNew) {
    clearTimeout(settleT);
    settleT = setTimeout(settle, 350);
  }
  keepPan();
  if (wNew) reaim();
  restGrips();
}
function settle() {
  if (sizeNeck(true)) keepPan();
  if (!paged) fitLand();
  reaim();
}
// The chords above the neck changed height (the fonts, the layout of Practice): in short landscape the neck fits again.
export function refit() {
  restGrips();
  if (view !== null && side() && sizeNeck(true)) keepPan();
}
function keepPan() {
  const g = G(),
    v = st.view;
  // the same middle as before (an end of the neck stays at its end); a view never placed yet gets its policy
  if (g.over) {
    if (pan[v] != null) centreOn(pan[v], true);
    else {
      const p = plan(model(st));
      if (p.go) p.go();
    }
    findGrip();
  }
  wideUi(model(st));
}
let rsz = 0;
addEventListener('resize', () => {
  intent = 0; // the browser's own scroll as the neck changes width is not the player's pan
  cancelAnimationFrame(rsz);
  rsz = requestAnimationFrame(resized);
});

// The player's own pan: a scroll soon after a touch, a press or the wheel on the neck.
{
  const w = wrap();
  for (const ev of ['pointerdown', 'touchstart', 'wheel'])
    w.addEventListener(ev, () => (intent = performance.now() + 1200), { passive: true });
  w.addEventListener(
    'scroll',
    () => {
      const now = performance.now();
      if (now > intent) return;
      intent = now + 800;
      const g = G();
      pan[st.view] = (g.w.scrollLeft + g.cw / 2 - g.off) / g.k;
      if (rt.playing && st.view !== 'map' && !held) {
        held = true;
        followUi();
      }
    },
    { passive: true },
  );
}

// Following the note being heard (runShow in js/view-scale.js), in One string and Diagonal run. It moves only when
// the note comes within a fret of the edge it travels towards (or is out of view), by a group of frets: the note then
// sits a quarter in from the edge it came from, the rest of the window ahead. Notes stepping back a little (a
// diagonal run goes back up each string) do not move it.
let lastF = null,
  lastD = 1;
function travel(n) {
  if (st.view === 'run') return (rt.leg ? rt.leg === 'down' : st.rdir === 'down') ? -1 : 1;
  const d = lastF == null ? 0 : Math.sign(n[1] - lastF);
  lastF = n[1];
  if (d) lastD = d;
  return lastD;
}
export function followNote(n, force) {
  if (tight && goal === showPlayed) reaim();
  const dir = travel(n);
  if (st.view === 'map' || !st.follow || (held && !force)) return;
  const g = G();
  if (!g.over) return;
  const x = g.off + noteX(n[1]) * g.k,
    l = g.w.scrollLeft,
    r = l + g.cw,
    e = GEO.FW * 1.2 * g.k,
    out = x < l + GEO.FW * 0.3 * g.k || x > r - GEO.FW * 0.3 * g.k;
  if (!out && !(dir > 0 ? x > r - e : x < l + e)) return;
  scrollToPx(dir > 0 ? x - g.cw * 0.25 : x - g.cw * 0.75, true);
}
// Play starts: following (when on) takes over again.
export function followStart() {
  held = false;
  lastF = null;
  if (compact()) aim(showPlayed);
  followUi();
}

// Progression, Practice: Play brings the chords and the neck into view together, else the neck.
const showProg = () => {
  if (!rt.P) return;
  const d = dockTop(),
    n = $('neck').getBoundingClientRect(),
    s = (side() ? $('hd') : $('stripwrap')).getBoundingClientRect().top,
    low = n.bottom + gripRow(), // with the grips to play now and next
    top = low - s <= d ? s : n.top;
  if (low > d) scrollPage(Math.min(low - d, Math.max(0, top)));
  else if (top < 0) scrollPage(top);
};
export function progStart() {
  findGrip();
  if (compact() && html.classList.contains('pprac')) aim(showProg);
}

// The toolbar buttons that only make sense when the neck does not fit: Follow and Back to start (a route wider than
// the window), Show box 1 and Show box 2 (two boxes that cannot be framed together); toolbar() hides them with the
// rest (data-wide, data-far), from what was measured here.
const W = { route: false, far: false, B: null };
export const wideNow = k => W[k];
function wideUi(m) {
  const g = G(),
    v = st.view,
    q = v === 'run' || v === 'one' ? seqFor(st, m) : [],
    B = boxes(m);
  W.route = g.over && q.length > 1 && !fits(...span(q), g);
  W.far = g.over && !!B && !!B.two && !fits(...B.all, g);
  $('follow').hidden = !W.route || !['run', 'one'].includes(v);
  $('rhome').hidden = !W.route || v !== 'run' || rt.picking;
  W.B = g.over && B && B.two ? B : null; // two boxes on a neck that scrolls: their ears may be out of view
  edgeUi();
  $('rhome').setAttribute('aria-label', L('rhome'));
  $('rhome').dataset.tip = L('rhome');
  [1, 2].forEach(n => {
    $('bxgo' + n).setAttribute('aria-label', L('bxgo', { n }));
    $('bxgo' + n).dataset.tip = L('bxgo', { n });
  });
  followUi();
  pickBar();
}
function followUi() {
  const b = $('follow'),
    on = st.follow && !held,
    t = L(st.view === 'one' ? 'fl_one' : 'fl_run') + (st.follow && held ? ' ' + L('fl_held') : '');
  b.setAttribute('aria-pressed', String(on));
  b.setAttribute('aria-label', t);
  b.dataset.tip = t;
  b.classList.toggle('held', st.follow && held);
}
$('follow').onclick = () => {
  if (st.follow && held) {
    held = false;
    if (rt.cur) followNote(rt.cur, true);
  } else {
    st.follow = !st.follow;
    held = false;
    save();
    if (st.follow && rt.cur) followNote(rt.cur, true);
  }
  followUi();
};
$('rhome').onclick = () => {
  if (rt.playing) held = true; // the player asked to look at the start: following waits
  const m = model(st),
    q = seqFor(st, m);
  frameRun(m);
  if (compact() && q.length) aim(() => showNeck(q[0]));
  followUi();
};
// Show box 1 / 2: a button at the edge of the neck, on the side where that box lies out of view (two boxes that cannot
// be framed together), so it takes no room in the toolbar. Updated on every scroll of the neck.
function edgeUi() {
  const B = W.B,
    box = $('bxedge'),
    wr = wrap().getBoundingClientRect(),
    side = {};
  for (const n of [1, 2]) {
    const ear = $('bxe' + n);
    let sd = '';
    // the action shows when its box's ear (the handle that moves it) cannot be reached: not all in view
    if (B && !ear.hidden && ear.getClientRects().length) {
      const r = ear.getBoundingClientRect();
      sd = r.left < wr.left + 2 ? 'l' : r.right > wr.right - 2 ? 'r' : '';
    }
    side[n] = sd;
    $('bxgo' + n).hidden = !sd;
    $('bxgo' + n).dataset.side = sd;
  }
  // both on one side: box 2's button moves inwards beside box 1's
  $('bxgo2').toggleAttribute('data-stack', !!side[1] && side[1] === side[2]);
  if (B) {
    const nr = $('neck').getBoundingClientRect();
    // over the fret numbers, under the low E string's notes: no note is covered
    const y = nr.top - box.getBoundingClientRect().top + ((GEO.Y0 + 5 * GEO.SP + 15) / GEO.H) * nr.height;
    box.style.setProperty('--y', Math.round(y) + 'px');
  }
}
{
  let raf = 0;
  wrap().addEventListener(
    'scroll',
    () => {
      if (W.B && !raf)
        raf = requestAnimationFrame(() => {
          raf = 0;
          edgeUi();
        });
    },
    { passive: true },
  );
}
for (const n of [1, 2])
  $('bxgo' + n).onclick = () => {
    const B = boxes(model(st));
    if (B) frame(...(n === 1 || !B.two ? B.one : B.two));
    edgeUi();
  };
// Pick mode on a phone: a bar above the neck says what to do, with Cancel (the legend under the neck is out of sight).
function pickBar() {
  const on = compact() && st.view === 'run' && rt.picking,
    was = !$('pickbar').hidden;
  $('pickbar').hidden = !on;
  if (on && !was) aim(clearDock); // laid out with the bar
  if (on) $('pickbartxt').textContent = L(st.rdir === 'both' ? 'pk_bar_both' : 'pk_bar');
}
$('pickcancel').onclick = () => {
  $('pick').click(); // as the pin does
  $('pick').focus();
};
