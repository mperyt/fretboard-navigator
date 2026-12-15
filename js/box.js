// Neckster: the Box toggle (the key's CAGED shape over the neck) and the ◀ shape ▶ navigation in the toolbar.
import { model, boxWin, boxIdx, boxAllowed, boxFit } from './music.js';
import { $ } from './ui-kit.js';
import { st } from './state.js';
import { L } from './i18n.js';
import { set } from './app.js';
export const boxOn = S => (S.view === 'map' && S.mbox) || (S.view === 'run' && S.rbox) || (S.view === 'prog' && S.pbox);
// The Box switch of the current view.
export const boxSw = () => (st.view === 'run' ? st.rbox : st.view === 'prog' ? st.pbox : st.mbox);
// The Box toggle and the shape navigation; returns whether the box is on in this view.
export function boxUi(m) {
  // The box overlay: one switch per view (st.mbox, st.rbox), one shape for both (st.cg). In Diagonal run only the
  // shapes that overlap the run are allowed: when the run changes, the shape moves to the nearest allowed one.
  const bon = boxSw(),
    bsw = $('boxsw');
  if (st.view === 'run' && st.rbox) st.cg = boxFit(st, m);
  bsw.setAttribute('aria-pressed', String(!!bon));
  bsw.setAttribute('aria-label', L('box'));
  bsw.dataset.tip =
    L('kt', { t: L('box'), k: 'B' }) +
    '. ' +
    L(st.view === 'run' ? 't_box_run' : st.view === 'prog' ? 't_box_prog' : 't_box_map');
  bsw.onclick = () => {
    if (st.view === 'prog') return set({ pbox: !st.pbox });
    if (st.view !== 'run') return set({ mbox: !st.mbox });
    if (st.rbox) return set({ rbox: false });
    // turning the box on in Diagonal run: the allowed shape nearest the nut for an up run, nearest the bridge going down
    const ok = boxAllowed(st, model(st));
    set({ rbox: true, cg: st.rdir === 'down' ? ok[ok.length - 1] : ok[0] });
  };
  const cw = boxWin(st),
    ci = boxIdx(st),
    ok = boxAllowed(st, m);
  $('cgname').textContent = L('cgname', { s: L('cg_' + cw.shape), p: cw.pat });
  $('cgfrets').textContent = L('cgfrets', { a: cw.lo, b: cw.hi });
  $('cgshort').textContent = L('cgshort', { s: L('cg_' + cw.shape), a: cw.lo, b: cw.hi });
  $('cglab').dataset.tip = L(st.view === 'run' ? 't_cg_run' : 't_cg');
  $('cgprev').setAttribute('aria-label', L('cgprev'));
  $('cgprev').dataset.tip = L('kt', { t: L('cgprev'), k: '←' });
  $('cgnext').setAttribute('aria-label', L('cgnext'));
  $('cgnext').dataset.tip = L('kt', { t: L('cgnext'), k: '→' });
  $('cgprev').disabled = !ok.some(j => j < ci);
  $('cgnext').disabled = !ok.some(j => j > ci);
  return bon;
}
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
// ◀ ▶ go to the previous or next allowed shape.
$('cgprev').onclick = () => {
  const i = boxIdx(st),
    ok = boxAllowed(st, model(st)).filter(j => j < i);
  if (!ok.length) return;
  set({ cg: ok[ok.length - 1] });
  showBox();
};
$('cgnext').onclick = () => {
  const i = boxIdx(st),
    ok = boxAllowed(st, model(st)).find(j => j > i);
  if (ok == null) return;
  set({ cg: ok });
  showBox();
};
