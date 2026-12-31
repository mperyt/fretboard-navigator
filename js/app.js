// Neckster: the page. The entry point: it loads every part of the page, and holds set(), ui() and draw().
// The parts: state.js (settings), i18n.js (texts, languages), header.js (what I study), toolbar.js and
// box.js (the toolbar above the neck), bends.js (Bend targets), keys.js (keyboard shortcuts), neck.js (the neck and its legend),
// view-scale.js (Neck map and One string), view-run.js (Diagonal run), view-prog.js and prog-play.js
// (Progression). They use the music model (music.js), the texts (strings.js) and sound (audio.js).
import {
  SC,
  model,
  parseChord,
  parseChart,
  chipEvents,
  chartChips,
  spell,
  startOpts,
  runOctDn,
  runFreeDn,
  runPath,
  seqFor,
  setNoteNames,
  cagedWindows,
  boxWin,
  boxNotes,
  boxSel,
  boxAllowed,
  boxFit,
  boxPair,
  boxShown,
  dualSel,
  pairFix,
  guideTones,
  guideMoves,
  progVoicings,
  arpNotes,
  bendTargets,
} from './music.js';
import { setOnBlocked } from './audio.js';
import { icon } from './icons.js';
import { $, tooltips } from './ui-kit.js';
import { st, save, rt } from './state.js';
import { applyStatic } from './i18n.js';
import { headerUi, headerTips, scaleInfo, refUi } from './header.js';
import { drawNeck, legend } from './neck.js';
import { boxUi, earsUi, cancelDrag } from './box.js';
import { bendUi, bendInfo } from './bends.js';
import { toolbar, syncPlay } from './toolbar.js';
import { initKeys } from './keys.js';
import { stop, scaleUi } from './view-scale.js';
import { runUi } from './view-run.js';
import { progUi, openShared } from './view-prog.js';
import { progStop, idleText, hushChip } from './prog-play.js';
import { layout, anchor } from './pan.js';
globalThis.__fn = {
  rt,
  SC,
  cagedWindows,
  boxWin,
  boxNotes,
  boxSel,
  boxAllowed,
  boxFit,
  boxPair,
  boxShown,
  dualSel,
  guideTones,
  guideMoves,
  progVoicings,
  runOctDn,
  runFreeDn,
  spell,
  model,
  runPath,
  seqFor,
  startOpts,
  parseChord,
  parseChart,
  chipEvents,
  chartChips,
  arpNotes,
  bendTargets,
}; // for the browser tests
// Change settings: saves them, stops playback, ends pick mode and draws the page again.
export function set(p) {
  $('pnote').textContent = ''; // the preset notice lasts until the next change
  cancelDrag(); // a box's ear still being dragged goes back (a new view, scale or setting)
  // A new tonic or scale keeps the box near the same frets: the shape whose window starts closest.
  if (('t' in p || 'sc' in p) && !('cg' in p)) {
    const lo = boxWin(st).lo,
      w = cagedWindows(p.t ?? st.t, p.sc ?? st.sc);
    let best = 0;
    w.forEach((x, i) => {
      if (Math.abs(x.lo - lo) < Math.abs(w[best].lo - lo)) best = i;
    });
    p = Object.assign({}, p, { cg: best });
  }
  // Two boxes: the second keeps its distance from the first where it can, else the nearest neighbour on that side,
  // then on the other side, else one box (pairFix).
  if ('cg' in p && !('cgd' in p) && st.cgd)
    p = Object.assign({}, p, {
      cgd: pairFix(cagedWindows(p.t ?? st.t, p.sc ?? st.sc).length, p.cg, st.cgd),
    });
  Object.assign(st, p);
  save();
  rt.picking = false;
  rt.runnote = '';
  stop();
  if ('view' in p || 't' in p) hushChip();
  // another practice scale leaves the chords alone, so the progression plays on (Maciej's brief, 22 Dec 2026)
  if (rt.P && !(st.view === 'prog' && 'sc' in p && !['t', 'chips', 'csc', 'bpb', 'view'].some(k => k in p))) progStop();
  ui();
}
function sndMsg(on) {
  const el = $('sndmsg');
  if (el) el.hidden = !on;
}
setOnBlocked(sndMsg);
export function draw() {
  const S = rt.pairp ? { ...st, ...rt.pairp } : st; // while an ear is dragged: the boxes it would give
  drawNeck(S);
  legend(S); // from the same state, so it never names what is no longer drawn
  earsUi();
  refUi(); // the reference of the intervals follows the current chord
  bendInfo(); // so does the explanation of the bends
}
// Builds the controls for the current state, then draws the neck.
export function ui() {
  setNoteNames(st.nn);
  const m = model(st),
    seven = m.s.idx.length === 7;
  headerUi(m);
  progUi();
  runUi();
  scaleUi();
  const bon = boxUi(m);
  toolbar(bon);
  applyStatic();
  if (!rt.P) $('pstat').textContent = idleText();
  syncPlay();
  headerTips(m);
  scaleInfo(m, seven);
  bendUi();
  draw();
  anchor(); // on a phone: where the neck is scrolled (each view's own place) and the buttons that depend on it
}
layout(); // phone or desktop layout, before the first drawing
tooltips();
initKeys();
document.querySelectorAll('[data-ic]').forEach(el => (el.outerHTML = icon(el.dataset.ic)));
ui();
openShared(); // a shared progression in the link (#p=…)
