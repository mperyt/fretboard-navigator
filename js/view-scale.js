// Neckster: Neck map and One string: the string and direction controls, playback of a run, a string or the box
// (eighth notes at st.bpm), and the MusicXML export of what Play plays.
import { OPEN, pretty, spell, model, seqFor, cagedWindows, boxPair, dualRun } from './music.js';
import { musicXML } from './musicxml.js';
import { pluck, startScheduler } from './audio.js';
import { icon } from './icons.js';
import { $, seg } from './ui-kit.js';
import { st, rt, save } from './state.js';
import { L, strLab } from './i18n.js';
import { syncPlay } from './toolbar.js';
import { set, draw, ui } from './app.js';
const pitch = n => OPEN[n[0]] + n[1];
export function stop() {
  if (rt.R) {
    const r = rt.R;
    rt.R = null;
    r.sched.stop();
  }
  rt.playing = false;
  rt.cur = null;
  rt.leg = null;
  syncPlay();
}
// Runs, one string and box: one scheduler event per eighth note at st.bpm.
function startSteps(steps) {
  // a loop restarts after the first note when the sequence ends on the note it started on
  const loopFrom = steps.length > 1 && pitch(steps[0].n) === pitch(steps[steps.length - 1].n) ? 1 : 0;
  rt.R = { steps, loopFrom, i: 0, shown: -1 };
  rt.R.sched = startScheduler({
    lead: 0.05,
    step: runStep,
    show: runShow,
    done: () => {
      stop();
      draw();
    },
  });
  if (!rt.R.sched) {
    rt.R = null;
    return;
  }
  rt.playing = true;
  syncPlay();
}
function runStep(time) {
  if (rt.R.i >= rt.R.steps.length) {
    if (st.loop && rt.R.steps.length > 1) rt.R.i = rt.R.loopFrom;
    else return null;
  }
  const x = rt.R.steps[rt.R.i++];
  pluck(pitch(x.n), time);
  return { dur: 30 / st.bpm, mark: x };
}
function runShow(x, now, t) {
  if (t === rt.R.shown) return;
  rt.R.shown = t;
  rt.cur = x.n;
  rt.leg = x.leg || null;
  draw();
  follow(x.n);
}
// On a narrow window the neck scrolls sideways: keep the note being heard in view, scrolling only when it would
// leave it (not on every note), and without the smooth motion when reduced motion is asked for.
function follow(n) {
  const w = $('neck').parentElement;
  if (!w || w.scrollWidth <= w.clientWidth + 1) return;
  const r = $('neck').getBoundingClientRect(),
    sc = r.width / 1240,
    x = r.left - w.getBoundingClientRect().left + w.scrollLeft + (n[1] === 0 ? 46 : 70 + (n[1] - 0.5) * 52) * sc,
    pad = 40 * sc;
  if (x - pad >= w.scrollLeft && x + pad <= w.scrollLeft + w.clientWidth) return;
  const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  w.scrollTo({ left: Math.max(0, x - w.clientWidth / 3), behavior: smooth ? 'smooth' : 'auto' });
}
export function play() {
  if (rt.playing) {
    stop();
    draw();
    return;
  }
  const m = model(st),
    q = seqFor(st, m);
  if (!q.length) return;
  // Both directions: each note knows its way, so the other way can be dimmed; the top note already belongs to the
  // way down, so the player sees where to go next as it sounds.
  const D = st.view === 'run' && st.rdir === 'both' ? dualRun(st, m) : null,
    turn = D && D.ok ? D.up.length - 1 : -1;
  if (D && !st.bhint) {
    st.bhint = true; // the hint under the neck has done its job
    save();
    ui();
  }
  startSteps(q.map((n, i) => ({ n, leg: turn < 0 ? null : i < turn ? 'up' : 'down' })));
}
// The toolbar's Export button: the notes Play plays, as a MusicXML file with tab (Guitar Pro, MuseScore, TuxGuitar).
function exportName() {
  const parts = [pretty(spell(st.t, st.sc)[0]) + ' ' + L('scl_' + st.sc), L('v_' + st.view)];
  if (st.view === 'run') parts.push(L(st.rdir === 'both' ? 'rboth' : st.rdir));
  else {
    if (st.view === 'one') parts.push(L('string') + ' ' + (st.str + 1));
    else {
      // the box, or both boxes (E 5–8 + D 7–10)
      const W = cagedWindows(st.t, st.sc),
        P = boxPair(st, model(st));
      parts.push(
        [P.i, P.j]
          .filter(i => i != null)
          .map(i => L('cgshort', { s: L('cg_' + W[i].shape), a: W[i].lo, b: W[i].hi }))
          .join(' + '),
      );
    }
    parts.push(L(st.dir));
  }
  return parts.join(' · ');
}
function exportXML() {
  const m = model(st),
    q = seqFor(st, m);
  if (!q.length) return;
  const xml = musicXML(q, st, m, { title: exportName() }),
    slug = [spell(st.t, st.sc)[0].replace('#', 's'), st.sc, st.view, st.view === 'run' ? st.rdir : st.dir]
      .join('-')
      .toLowerCase(),
    a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([xml], { type: 'application/vnd.recordare.musicxml+xml' }));
  a.download = `neckster-${slug}.musicxml`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
$('export').onclick = exportXML;
// The string (One string) and the direction (One string, and Neck map with the box on), and the tempo.
export function scaleUi() {
  seg(
    'str',
    [5, 4, 3, 2, 1, 0].map(s => {
      const t = L('t_str', { n: s + 1, s: strLab(s) });
      return [s, String(s + 1), L('kt', { t, k: s + 1 }), t];
    }),
    st.str,
    v => set({ str: +v }),
  );
  seg(
    'dir',
    [
      ['up', icon('arrow_upward'), L('up'), L('up')],
      ['down', icon('arrow_downward'), L('down'), L('down')],
      ['both', icon('swap_vert'), L('both'), L('both')],
    ],
    st.dir,
    v => set({ dir: v }),
  );
  $('bpm').value = st.bpm;
  $('bpmv').textContent = st.bpm;
}
