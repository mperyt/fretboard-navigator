// Neckster: the Box toggle (the key's CAGED shape over the neck) and the ◀ shape ▶ navigation in the toolbar.
// The ears above the neck: one box has an ear at its left end; two boxes (Add box) a numbered ear each. Drag one (or
// focus it and use ← →) to move that box.
import { model, boxIdx, boxAllowed, boxFit, cagedWindows, boxPair, boxShown, pairJ, pairFix } from './music.js';
import { $, esc, menu, tipOff } from './ui-kit.js';
import { st, rt, save } from './state.js';
import { L } from './i18n.js';
import { set, draw, ui } from './app.js';
import { legend } from './neck.js';
import { toolbar } from './toolbar.js';
import { GEO, boxL, boxR, anchor } from './pan.js';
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
    // Neck map: Play plays the box, so a change stops it. Progression and Diagonal run only draw the box: playback
    // goes on (Maciej, 21 Dec 2026).
    if (st.view === 'prog') return liveBox({ pbox: !st.pbox });
    if (st.view !== 'run') return set({ mbox: !st.mbox });
    if (st.rbox) return liveBox({ rbox: false });
    // turning the box on in Diagonal run: two boxes kept come back when both are along the run; else the allowed
    // shape nearest the nut for an up run, nearest the bridge going down
    const m2 = model(st),
      ok = boxAllowed(st, m2);
    if (boxPair({ ...st, rbox: true }, m2).j != null) return liveBox({ rbox: true });
    liveBox({ rbox: true, cg: st.rdir === 'down' ? ok[ok.length - 1] : ok[0] });
  };
  const W = cagedWindows(st.t, st.sc),
    P = boxPair(st, m),
    two = P.j != null,
    cw = W[P.i],
    ci = P.i,
    ok = boxAllowed(st, m);
  $('cgname').textContent = L('cgname', { s: L('cg_' + cw.shape), p: cw.pat });
  $('cgfrets').textContent = L('cgfrets', { a: cw.lo, b: cw.hi });
  $('cgshort').textContent = L('cgshort', { s: L('cg_' + cw.shape), a: cw.lo, b: cw.hi });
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
// The Box switch in Progression and Diagonal run: saved and redrawn, playback goes on.
function liveBox(p) {
  cancelDrag();
  if ('cg' in p && st.cgd) p = { ...p, cgd: pairFix(cagedWindows(st.t, st.sc).length, p.cg, st.cgd) };
  Object.assign(st, p);
  save();
  ui();
}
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
// ◀ ▶ go to the previous or next allowed shape. Two boxes move together, one shape each, keeping their order.
function navBox(d) {
  const m = model(st),
    P = boxPair(st, m),
    ok = boxAllowed(st, m);
  if (P.j != null) {
    if (!ok.includes(P.i + d) || !ok.includes(P.j + d)) return;
    pairSet({ cg: P.i + d });
  } else {
    const c = ok.filter(j => (d < 0 ? j < P.i : j > P.i));
    if (!c.length) return;
    pairSet({ cg: d < 0 ? c[c.length - 1] : c[0] });
  }
}
$('cgprev').onclick = () => navBox(-1);
$('cgnext').onclick = () => navBox(1);

// ---------- The ears: moving a box ----------
// One box has an ear on its upper edge at its left end: dragging it moves the box to any shape (in Diagonal run,
// along the run), as ◀ ▶ would. With two boxes each box has a numbered ear on its upper edge: the lower box's at its left end, the higher box's at its right end.
// Dragging an ear moves that box to another shape, as picking it in the menu would; the boxes never cross (the lower
// one goes from the lowest shape up to just below the other, the higher one from just above the other to the
// highest; in Diagonal run, only shapes along the run). ← → step one shape, Home End go to the ends, Esc leaves.
// Where the ears sit, in the neck's SVG units (as drawNeck draws it).
const xLeft = f => boxL(f),
  xRight = f => boxR(f),
  pc = x => (x / GEO.W) * 100 + '%';
// The pair shown: the one being dragged (rt.pairp, not saved yet), else the saved one.
const pairNow = m => boxPair(rt.pairp ? { ...st, ...rt.pairp } : st, m);
// The shapes ear n (1: the first box, 2: the second) can take, lowest first, and where its ear would sit for each.
// One box: every allowed shape, the ear at its left end.
function earStops(P, ok, W, n) {
  if (P.j == null) return { low: true, ks: ok, xs: ok.map(k => xLeft(W[k].lo)) };
  const me = n === 1 ? P.i : P.j,
    other = n === 1 ? P.j : P.i,
    low = me < other,
    ks = ok.filter(k => (low ? k < other : k > other));
  return { low, ks, xs: ks.map(k => (low ? xLeft(W[k].lo) : xRight(W[k].hi))) };
}
// The pair with box n on shape k (the other box stays where it is). One box: the box on shape k (a pair kept but not
// shown, in Diagonal run, is kept, as ◀ ▶ keep it).
const pairAt = (P, n, k) =>
  P.j == null ? { cg: k, cgd: st.cgd } : n === 1 ? { cg: k, cgd: P.j - k } : { cg: P.i, cgd: k - P.i };
// The ears, called after every drawing.
export function earsUi() {
  const box = $('bxears'),
    m = model(st),
    P = pairNow(m),
    on = boxOn(st) && !rt.picking,
    two = P.j != null;
  box.hidden = !on;
  if (!on) return;
  const W = cagedWindows(st.t, st.sc),
    ok = boxAllowed(st, m);
  $('bxe2').hidden = !two;
  $('bxe1').classList.toggle('one', !two);
  for (const n of two ? [1, 2] : [1]) {
    const e = $('bxe' + n),
      i = n === 1 ? P.i : P.j,
      w = W[i],
      S = earStops(P, ok, W, n);
    e.style.left = pc(S.low ? xLeft(w.lo) : xRight(w.hi));
    e.classList.toggle('low', S.low);
    e.dataset.shape = w.shape;
    e.querySelector('b').textContent = two ? n : '';
    e.setAttribute('aria-label', two ? L('bx_ear', { n }) : L('bx_ear1'));
    e.setAttribute('aria-valuemin', '1');
    e.setAttribute('aria-valuemax', String(S.ks.length));
    e.setAttribute('aria-valuenow', String(S.ks.indexOf(i) + 1));
    e.setAttribute('aria-valuetext', L('bx_one', { s: L('cg_' + w.shape), a: w.lo, b: w.hi }));
    e.dataset.tip = L(two ? 't_bx_ear' : 't_bx_ear1');
  }
}
// Redraws what a new pair changes, without stopping what plays: the toolbar, the legend, the neck.
function refresh() {
  const m = model(st);
  toolbar(boxUi(m));
  legend(m, m.s.idx.length === 7);
  draw();
  anchor(); // a new box: brought into view on a phone
}
let drag = null;
// A drag that ends without release (Esc, a cancelled pointer, a lost capture, any set()): the boxes go back.
export function cancelDrag() {
  tipOff(false);
  if (!drag && !rt.pairp) return;
  drag = null;
  rt.pairp = null;
  const m = model(st);
  legend(m, m.s.idx.length === 7);
  draw();
}
// Box n of the pair to shape k: saved (pairSet; in Neck map Play stops, as Play plays the boxes).
function earTo(n, k) {
  const m = model(st),
    P = boxPair(st, m),
    cur = n === 1 ? P.i : P.j;
  if ((n === 2 && P.j == null) || k == null || k === cur) return;
  pairSet(pairAt(P, n, k));
}
const svgX = cx => {
  const r = $('neck').getBoundingClientRect();
  return ((cx - r.left) / r.width) * GEO.W;
};
// The note under an ear at the pointer, clicked as if the ear were not there (it plays, or in pick mode sets the start).
function throughEar(e, ev) {
  const ears = $('bxears');
  ears.style.pointerEvents = 'none';
  const under = document.elementFromPoint(ev.clientX, ev.clientY);
  ears.style.pointerEvents = '';
  const g = under && $('neck').contains(under) && under.closest('[data-s]');
  if (!g) return false;
  rt.pairp = null;
  e.blur();
  g.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: ev.clientX, clientY: ev.clientY }));
  return true;
}
for (const n of [1, 2]) {
  const e = $('bxe' + n);
  e.addEventListener('pointerdown', ev => {
    if (ev.button !== 0 || drag) return;
    ev.preventDefault();
    const m = model(st),
      P = boxPair(st, m);
    if (n === 2 && P.j == null) return;
    tipOff(true);
    drag = {
      id: ev.pointerId,
      n,
      x0: ev.clientX,
      y0: ev.clientY,
      slop: ev.pointerType === 'mouse' ? 4 : 10, // a finger moves a little during a tap
      far: 0, // the farthest the pointer went from where it pressed
      moved: false,
      P,
      ...earStops(P, boxAllowed(st, m), cagedWindows(st.t, st.sc), n),
    };
    try {
      e.setPointerCapture(ev.pointerId);
    } catch (err) {}
    e.focus({ preventScroll: true });
  });
  e.addEventListener('pointermove', ev => {
    if (!drag || drag.id !== ev.pointerId) return;
    drag.far = Math.max(drag.far, Math.hypot(ev.clientX - drag.x0, ev.clientY - drag.y0));
    if (Math.abs(ev.clientX - drag.x0) > drag.slop) drag.moved = true;
    if (!drag.moved) return;
    // on a narrow screen the neck scrolls: near an edge of the window onto it, scroll it along
    const wrap = document.querySelector('.neckwrap'),
      wr = wrap.getBoundingClientRect();
    if (wrap.scrollWidth > wrap.clientWidth) {
      if (ev.clientX < wr.left + 32) wrap.scrollLeft -= 16;
      else if (ev.clientX > wr.right - 32) wrap.scrollLeft += 16;
    }
    const x = svgX(ev.clientX);
    let best = 0;
    drag.xs.forEach((p, k) => {
      if (Math.abs(x - p) < Math.abs(x - drag.xs[best])) best = k;
    });
    const p = pairAt(drag.P, n, drag.ks[best]);
    if (!rt.pairp || rt.pairp.cg !== p.cg || rt.pairp.cgd !== p.cgd) {
      rt.pairp = p;
      draw();
      const m = model(st);
      legend(m, m.s.idx.length === 7);
    }
  });
  e.addEventListener('pointerup', ev => {
    if (!drag || drag.id !== ev.pointerId) return;
    const p = rt.pairp,
      tap = !drag.moved && drag.far <= drag.slop; // a swipe up or down on an ear is no tap
    drag = null;
    // a tap (no drag) on the ear over a note is a tap on that note: the ear's hit area reaches the high E string
    if (tap) {
      tipOff(false);
      if (throughEar(e, ev)) return;
    }
    rt.pairp = null;
    tipOff(false);
    if (p && (p.cg !== st.cg || p.cgd !== st.cgd)) pairSet(p);
    else draw();
  });
  e.addEventListener('pointercancel', cancelDrag);
  e.addEventListener('lostpointercapture', () => drag && cancelDrag());
  // The ear as a slider: ← → move this box one shape along the neck, Home and End to the farthest it can go toward
  // the nut and toward the bridge; Esc leaves the ear (← → then move both boxes again).
  e.addEventListener('keydown', ev => {
    if (ev.ctrlKey || ev.altKey || ev.metaKey) return;
    const m = model(st),
      P = boxPair(st, m);
    if (n === 2 && P.j == null) return;
    const S = earStops(P, boxAllowed(st, m), cagedWindows(st.t, st.sc), n),
      at = S.ks.indexOf(n === 1 ? P.i : P.j),
      k = ev.key;
    if (k === 'Escape') {
      if (drag) cancelDrag();
      else e.blur();
    } else if (k === 'ArrowLeft' || k === 'ArrowDown') earTo(n, S.ks[at - 1]);
    else if (k === 'ArrowRight' || k === 'ArrowUp') earTo(n, S.ks[at + 1]);
    else if (k === 'Home') earTo(n, S.ks[0]);
    else if (k === 'End') earTo(n, S.ks[S.ks.length - 1]);
    else return;
    ev.preventDefault();
    if (k !== 'Escape' && document.activeElement !== e) e.focus({ preventScroll: true });
  });
}
