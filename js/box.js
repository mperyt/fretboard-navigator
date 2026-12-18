// Neckster: the Box toggle (the key's CAGED shape over the neck) and the ◀ shape ▶ navigation in the toolbar.
// Also the box's extensions (each view's own, BXK / bxOf in music.js): the handles under the neck and the − / + pop-up.
import {
  model,
  boxIdx,
  boxAllowed,
  boxFit,
  boxSel,
  bxOf,
  BXK,
  FMAX,
  cagedWindows,
  boxPair,
  boxShown,
  pairJ,
  pairFix,
} from './music.js';
import { $, esc, menu } from './ui-kit.js';
import { st, rt, save } from './state.js';
import { L } from './i18n.js';
import { set, draw } from './app.js';
import { legend } from './neck.js';
import { toolbar } from './toolbar.js';
export const boxOn = S => (S.view === 'map' && S.mbox) || (S.view === 'run' && S.rbox) || (S.view === 'prog' && S.pbox);
// The Box switch of the current view.
export const boxSw = () => (st.view === 'run' ? st.rbox : st.view === 'prog' ? st.pbox : st.mbox);
// The Box toggle and the shape navigation; returns whether the box is on in this view.
export function boxUi(m) {
  // The box overlay: one switch per view (st.mbox, st.rbox), one shape for both (st.cg). In Diagonal run only the
  // shapes that overlap the run are allowed: when the run changes, the shape moves to the nearest allowed one.
  const bon = boxSw(),
    bsw = $('boxsw');
  // with two boxes kept, the run's fit is shown without being saved (boxPair), so the pair comes back elsewhere
  if (st.view === 'run' && st.rbox && !pairKept()) st.cg = boxFit(st, m);
  bsw.setAttribute('aria-pressed', String(!!bon));
  bsw.setAttribute('aria-label', L('box'));
  bsw.dataset.tip =
    L('kt', { t: L('box'), k: 'B' }) +
    '. ' +
    L(st.view === 'run' ? 't_box_run' : st.view === 'prog' ? 't_box_prog' : 't_box_map') +
    ' ' +
    L('t_box_two');
  bsw.onclick = () => {
    if (st.view === 'prog') return set({ pbox: !st.pbox });
    if (st.view !== 'run') return set({ mbox: !st.mbox });
    if (st.rbox) return set({ rbox: false });
    // turning the box on in Diagonal run: two boxes kept come back when both are along the run; else the allowed
    // shape nearest the nut for an up run, nearest the bridge going down
    const m2 = model(st),
      ok = boxAllowed(st, m2);
    if (boxPair({ ...st, rbox: true }, m2).j != null) return set({ rbox: true });
    set({ rbox: true, cg: st.rdir === 'down' ? ok[ok.length - 1] : ok[0] });
  };
  const W = cagedWindows(st.t, st.sc),
    P = boxPair(st, m),
    two = P.j != null,
    cw = W[P.i],
    ci = P.i,
    ok = boxAllowed(st, m);
  $('cgname').textContent = L('cgname', { s: L('cg_' + cw.shape), p: cw.pat });
  extUi(m);
  $('cglab').dataset.tip = L(st.view === 'run' ? 't_cg_run' : 't_cg');
  $('cglab').hidden = two;
  $('cgpair').hidden = !two;
  $('cgnav').classList.toggle('two', two);
  if (two) pairUi(W, P, ok);
  // Add box: the shape just above, or just below at the top of the neck (in Diagonal run, along the run only)
  const add = $('cgadd'),
    to = [ci + 1, ci - 1].find(j => ok.includes(j));
  add.hidden = two || P.fell;
  add.disabled = to == null;
  add.setAttribute('aria-label', L('bx_add'));
  add.dataset.tip = to == null ? L('t_bx_noadd') : L('t_bx_add');
  const pv = two ? 'cgprev2' : 'cgprev',
    nx = two ? 'cgnext2' : 'cgnext';
  $('cgprev').setAttribute('aria-label', L(pv));
  $('cgprev').dataset.tip = L('kt', { t: L(pv), k: '←' });
  $('cgnext').setAttribute('aria-label', L(nx));
  $('cgnext').dataset.tip = L('kt', { t: L(nx), k: '→' });
  // two boxes move together, one shape at a time, only when both can (no wrap from one end of the neck to the other)
  $('cgprev').disabled = two ? !(ok.includes(P.i - 1) && ok.includes(P.j - 1)) : !ok.some(j => j < ci);
  $('cgnext').disabled = two ? !(ok.includes(P.i + 1) && ok.includes(P.j + 1)) : !ok.some(j => j > ci);
  // said by screen readers when the boxes change
  const one = i => L('bx_one', { s: L('cg_' + W[i].shape), a: W[i].lo, b: W[i].hi });
  let live = '';
  if (bon && two) {
    const n = boxShown(st, m).shared.length;
    live = L('bx_live', { a: one(P.i), b: one(P.j), c: n ? L('bx_shared', { n }) : L('bx_noshared') });
  } else if (bon) live = one(P.i);
  if ($('bxlive').textContent !== live) $('bxlive').textContent = live;
  return bon;
}
// Two boxes kept (st.cgd) for the current shape: shown in every view where both fit (boxPair).
const pairKept = () => pairJ(cagedWindows(st.t, st.sc).length, boxIdx(st), st.cgd) != null;
// A change of the two boxes. In Neck map Play plays the boxes: it stops (set). Elsewhere the boxes are only shown:
// what plays goes on (the beat and the chart of a progression, a run).
function pairSet(p) {
  if (st.view === 'map') return set(p);
  cancelDrag();
  if ('cg' in p && !('cgd' in p)) p = { ...p, cgd: pairFix(cagedWindows(st.t, st.sc).length, p.cg, st.cgd) };
  Object.assign(st, p);
  save();
  refresh();
}
// The two labels between ◀ and ▶: the first box (with its remove button), the second as a menu to change it (and
// its remove button). Each label carries its shape's colour and its number, as on the neck.
function pairUi(W, P, ok) {
  const lab = i => L('bx_lab', { s: L('cg_' + W[i].shape), p: W[i].pat, a: W[i].lo, b: W[i].hi }),
    one = i => L('bx_one', { s: L('cg_' + W[i].shape), a: W[i].lo, b: W[i].hi });
  $('cgb1').dataset.shape = W[P.i].shape;
  $('cgb2').dataset.shape = W[P.j].shape;
  const short = i => L('cgshort', { s: L('cg_' + W[i].shape), a: W[i].lo, b: W[i].hi });
  $('cgp1').innerHTML = `<span class="cgl">${esc(lab(P.i))}</span><span class="cgs">${esc(short(P.i))}</span>`;
  $('cgb1').dataset.tip = one(P.i);
  for (const [id, k, i] of [
    ['cgx1', 'bx_rm1', P.i],
    ['cgx2', 'bx_rm2', P.j],
  ]) {
    $(id).setAttribute('aria-label', L(k, { t: one(i) }));
    $(id).dataset.tip = L(k, { t: one(i) });
  }
  // the second box: the first box's neighbours first, then the other shapes (all but the first box), lowest first
  const near = [P.i - 1, P.i + 1].filter(j => ok.includes(j)),
    rest = ok.filter(j => j !== P.i && !near.includes(j));
  menu($('cgp2'), {
    items: near.map(j => [j, lab(j)]).concat(rest.map((j, k) => [j, lab(j), k === 0 && near.length > 0])),
    value: P.j,
    label: L('bx_second'),
    text: lab(P.j),
    short: short(P.j),
    tip: L('t_bx_second'),
    chip: true,
    onSelect: j => pairSet({ cgd: +j - P.i }),
  });
}
$('cgadd').onclick = () => {
  const m = model(st),
    P = boxPair(st, m),
    ok = boxAllowed(st, m),
    to = [P.i + 1, P.i - 1].find(j => ok.includes(j));
  if (P.j != null || to == null) return;
  pairSet({ cg: P.i, cgd: to - P.i });
};
// Remove the second box: back to the first alone, with its extensions. Remove the first: the second stays, alone.
$('cgx2').onclick = () => {
  pairSet({ cgd: 0 });
  $('cgadd').focus();
};
$('cgx1').onclick = () => {
  const P = boxPair(st, model(st));
  if (P.j == null) return;
  pairSet({ cg: P.j, cgd: 0 });
  $('cgadd').focus();
};
// On a narrow screen the neck scrolls sideways: bring the new shape into view.
function showBox() {
  const el = $('boxshape'),
    wrap = document.querySelector('.neckwrap');
  if (!el || wrap.scrollWidth <= wrap.clientWidth) return;
  const r = el.getBoundingClientRect(),
    w = wrap.getBoundingClientRect();
  if (r.left < w.left || r.right > w.right)
    wrap.scrollBy({ left: r.left + r.width / 2 - (w.left + w.width / 2), behavior: 'smooth' });
}
// ◀ ▶ go to the previous or next allowed shape. Two boxes move together, one shape each, keeping their order.
function navBox(d) {
  const m = model(st),
    P = boxPair(st, m),
    ok = boxAllowed(st, m);
  if (P.j != null) {
    if (!ok.includes(P.i + d) || !ok.includes(P.j + d)) return;
    set({ cg: P.i + d });
  } else {
    const c = ok.filter(j => (d < 0 ? j < P.i : j > P.i));
    if (!c.length) return;
    set({ cg: d < 0 ? c[c.length - 1] : c[0] });
  }
  showBox();
}
$('cgprev').onclick = () => navBox(-1);
$('cgnext').onclick = () => navBox(1);

// ---------- The box's extensions ----------
// The counts shown: the ones being dragged (rt.bxp, not saved yet), else the saved ones.
export const bxNow = () => rt.bxp || bxOf(st);
// The shape shown alone now (in Diagonal run, the run's fit when two boxes kept do not both fit the run).
const winNow = (m = model(st)) => cagedWindows(st.t, st.sc)[boxPair(st, m).i];
// The box shown now, with its extensions (see boxSel).
export const selNow = (m = model(st)) => boxSel(st, m, winNow(m), bxNow().l, bxNow().r);
// Where the outline's edges are, in the neck's SVG units (as drawNeck draws them).
const NUT = 70,
  FW = 52,
  VW = 1240;
const xLeft = f => (f === 0 ? NUT - 46 : NUT + (f - 1) * FW),
  xRight = f => NUT + f * FW;
const edges = b => {
  const B = b.bands.filter(Boolean);
  return [Math.min(...B.map(x => xLeft(x[0]))), Math.max(...B.map(x => xRight(x[1])))];
};
// The fret range and the counters in the toolbar (also while dragging).
function extUi(m) {
  // two boxes: each is its shape alone, the extensions wait (kept) until one box is left
  if (boxPair(st, m).j != null) {
    $('cgext').hidden = true;
    return;
  }
  const cw = winNow(),
    b = selNow(m),
    n = bxNow(),
    lim = n.l > b.L || n.r > b.R;
  $('cgfrets').textContent = L('cgfrets', { a: b.lo, b: b.hi });
  $('cgshort').textContent = L('cgshort', { s: L('cg_' + cw.shape), a: b.lo, b: b.hi });
  const ext = $('cgext');
  ext.hidden = false; // shown whenever the box is on: the way back to the shape alone is always in sight
  const w = L('bx_ext', { l: b.L, r: b.R }),
    sh = L('bx_extshort', { l: b.L, r: b.R });
  $('cgextw').textContent = lim ? L('bx_lim', { t: w }) : w;
  $('cgexts').textContent = lim ? L('bx_lim', { t: sh }) : sh;
  ext.classList.toggle('lim', lim);
  ext.classList.toggle('zero', !n.l && !n.r);
  ext.dataset.tip = L('t_bx_ext') + (lim ? ' ' + L('t_bx_lim', { l: b.maxL, r: b.maxR }) : '');
}
const vt = (k, f, side) =>
  L(side === 'l' ? 'bx_from' : 'bx_thru', {
    v: k === 0 ? L('bx_vt0') : k === 1 ? L('bx_vt1') : L('bx_vtn', { n: k }),
    f,
  });
// The handles under the neck: one at each outer edge of the box, on a thin line. Called after every drawing.
export function railUi() {
  const rail = $('bxrail'),
    on = boxOn(st) && !rt.picking && boxPair(st, model(st)).j == null;
  rail.hidden = !on;
  if (!on) {
    $('bxpop').hidden = true;
    return;
  }
  const b = selNow(),
    [x1, x2] = edges(b),
    pc = x => (x / VW) * 100 + '%',
    sh = winNow().shape;
  rail.dataset.shape = sh;
  $('bxline').style.left = pc(x1);
  $('bxline').style.width = ((x2 - x1) / VW) * 100 + '%';
  for (const [id, side, x, k, max, f] of [
    ['bxgl', 'l', x1, b.L, b.maxL, b.lo],
    ['bxgr', 'r', x2, b.R, b.maxR, b.hi],
  ]) {
    const g = $(id);
    g.style.left = pc(x);
    g.setAttribute('aria-label', L(side === 'l' ? 'bx_left' : 'bx_right'));
    g.setAttribute('aria-valuemin', '0');
    g.setAttribute('aria-valuemax', String(max));
    g.setAttribute('aria-valuenow', String(k));
    g.setAttribute('aria-valuetext', vt(k, f, side));
    g.dataset.tip = L('t_bx_grip');
  }
  const pop = $('bxpop');
  if (!pop.hidden) {
    const side = pop.dataset.side,
      k = side === 'l' ? b.L : b.R;
    pop.style.left = pc(side === 'l' ? x1 : x2);
    pop.classList.toggle('left', side === 'r');
    $('bxminus').disabled = k <= 0;
    $('bxplus').disabled = k >= (side === 'l' ? b.maxL : b.maxR);
  }
  $('bxminus').setAttribute('aria-label', L('bx_less'));
  $('bxplus').setAttribute('aria-label', L('bx_more'));
}
// Redraws what the extensions change, without stopping what plays: the toolbar label, the legend, the neck.
function refresh() {
  const m = model(st);
  toolbar(boxUi(m));
  legend(m, m.s.idx.length === 7);
  draw();
}
// Saves new counts. In Neck map with the box on, Play plays the box: a new box stops it (set), so the next Play
// plays the new one. Elsewhere the box is only shown: playback goes on.
function commit(l, r) {
  rt.bxp = null;
  const k = BXK[st.view];
  if (!k) return refresh();
  if (l === st[k[0]] && r === st[k[1]]) return refresh();
  const p = { [k[0]]: l, [k[1]]: r, bxhint: true };
  if (st.view === 'map') return set(p);
  Object.assign(st, p);
  save();
  refresh();
}
// One side moved by d steps (or to v), from the count in use (a count clipped here starts from what shows).
function step(side, d, v) {
  const b = selNow(),
    max = side === 'l' ? b.maxL : b.maxR,
    k = Math.max(0, Math.min(max, v ?? (side === 'l' ? b.L : b.R) + d));
  const s = bxOf(st);
  commit(side === 'l' ? k : s.l, side === 'r' ? k : s.r);
}
// Both sides back to the shape alone: a double-click on either handle.
export function resetBox() {
  $('bxpop').hidden = true;
  commit(0, 0);
}
$('bxminus').onclick = () => step($('bxpop').dataset.side, -1);
$('bxplus').onclick = () => step($('bxpop').dataset.side, 1);
function togglePop(side) {
  const pop = $('bxpop');
  pop.hidden = !pop.hidden && pop.dataset.side === side;
  pop.dataset.side = side;
  railUi();
}
document.addEventListener('pointerdown', e => {
  const pop = $('bxpop');
  if (!pop.hidden && !e.target.closest('#bxpop, .bxgrip')) pop.hidden = true;
});
// Dragging a handle: the box follows, snapped to whole steps, and is saved once, on release. Esc, a cancelled
// pointer or a lost capture before release put back the box as it was.
let drag = null;
export function cancelDrag() {
  if (!drag) return;
  drag = null;
  rt.bxp = null;
  refresh();
}
// Where the handle sits for each count of its side (the other side kept): equal places are spread out a little,
// outwards, so every step can be reached by dragging.
function stops(side, other) {
  const m = model(st),
    w = winNow(),
    max = side === 'l' ? boxSel(st, m, w, 0, 0).maxL : boxSel(st, m, w, 0, 0).maxR,
    xs = [];
  for (let k = 0; k <= max; k++) {
    const e = edges(boxSel(st, m, w, side === 'l' ? k : other, side === 'r' ? k : other));
    xs.push(side === 'l' ? e[0] : e[1]);
  }
  for (let i = 1; i < xs.length; i++)
    if (side === 'l' ? xs[i] > xs[i - 1] - 12 : xs[i] < xs[i - 1] + 12) xs[i] = xs[i - 1] + (side === 'l' ? -12 : 12);
  return xs;
}
const svgX = cx => {
  const r = $('neck').getBoundingClientRect();
  return ((cx - r.left) / r.width) * VW;
};
for (const [id, side] of [
  ['bxgl', 'l'],
  ['bxgr', 'r'],
]) {
  const g = $(id);
  g.addEventListener('pointerdown', e => {
    if (e.button !== 0 || drag) return;
    e.preventDefault();
    const b = selNow();
    rt.bxp = { l: b.L, r: b.R };
    drag = { id: e.pointerId, side, x0: e.clientX, moved: false, from: { ...rt.bxp } };
    drag.xs = stops(side, side === 'l' ? b.R : b.L);
    try {
      g.setPointerCapture(e.pointerId);
    } catch (err) {}
    g.focus({ preventScroll: true });
  });
  g.addEventListener('pointermove', e => {
    if (!drag || drag.id !== e.pointerId) return;
    if (Math.abs(e.clientX - drag.x0) > 4) drag.moved = true;
    if (!drag.moved) return;
    // on a narrow screen the neck scrolls: near an edge of the window onto it, scroll it along
    const wrap = document.querySelector('.neckwrap'),
      wr = wrap.getBoundingClientRect();
    if (wrap.scrollWidth > wrap.clientWidth) {
      if (e.clientX < wr.left + 32) wrap.scrollLeft -= 16;
      else if (e.clientX > wr.right - 32) wrap.scrollLeft += 16;
    }
    const x = svgX(e.clientX),
      cur = rt.bxp[side];
    let best = cur;
    drag.xs.forEach((p, k) => {
      if (Math.abs(x - p) + 6 < Math.abs(x - drag.xs[best])) best = k;
    });
    if (best !== cur) {
      rt.bxp = { ...rt.bxp, [side]: best };
      const m = model(st);
      extUi(m);
      legend(m, m.s.idx.length === 7);
      draw();
    }
  });
  g.addEventListener('pointerup', e => {
    if (!drag || drag.id !== e.pointerId) return;
    const d = drag;
    drag = null;
    if (!d.moved) {
      rt.bxp = null;
      togglePop(side);
      return;
    }
    // only the side dragged is saved; an unchanged side keeps its count (even one clipped here)
    const v = rt.bxp[side];
    const s = bxOf(st);
    if (v === d.from[side]) return commit(s.l, s.r);
    commit(side === 'l' ? v : s.l, side === 'r' ? v : s.r);
  });
  g.addEventListener('pointercancel', cancelDrag);
  g.addEventListener('lostpointercapture', cancelDrag);
  g.addEventListener('click', e => e.preventDefault());
  g.addEventListener('dblclick', e => {
    e.preventDefault();
    resetBox();
  });
  // The handle as a slider: ← → move this edge on the neck (so ← widens the left one), ↑ ↓ widen and narrow,
  // Home and End push this edge as far as it goes toward the nut and toward the bridge (Maciej, 17 Dec): on the left
  // handle Home widens it to the nut and End takes it back to the shape, on the right handle the other way round
  // (on a Mac laptop fn ← and fn →, which the browser reports as Home and End; ⌘ ← and ⌘ → do the same);
  // Enter or Space open − and +; Esc closes them, or else leaves the handle
  // (← → then move the shape again).
  g.addEventListener('keydown', e => {
    if (e.ctrlKey || e.altKey) return;
    const out = side === 'l' ? 'ArrowLeft' : 'ArrowRight',
      inw = side === 'l' ? 'ArrowRight' : 'ArrowLeft',
      k = e.key;
    const far =
      k === 'Home' || (e.metaKey && k === 'ArrowLeft')
        ? 'ArrowLeft'
        : k === 'End' || (e.metaKey && k === 'ArrowRight')
          ? 'ArrowRight'
          : null;
    if (far) step(side, 0, far === out ? FMAX + 1 : 0);
    else if (e.metaKey) return;
    else if (k === 'Escape') {
      if (drag) cancelDrag();
      else if (!$('bxpop').hidden) $('bxpop').hidden = true;
      // nothing to close: the handle lets go of the focus, so ← → move the shape again
      else g.blur();
    } else if (k === out || k === 'ArrowUp' || k === 'PageUp') step(side, 1);
    else if (k === inw || k === 'ArrowDown' || k === 'PageDown') step(side, -1);
    else if (k === 'Enter' || k === ' ') togglePop(side);
    else return;
    e.preventDefault();
  });
}
