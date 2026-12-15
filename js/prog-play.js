// Neckster: Progression playback: one scheduler event per beat, count-in, click and backing.
import { arpNotes } from './music.js';
import { pluck, clickAt, backAt, startScheduler } from './audio.js';
import { $ } from './ui-kit.js';
import { st, save, rt } from './state.js';
import { L } from './i18n.js';
import { syncPlay, toolbar } from './toolbar.js';
import { boxSw } from './box.js';
import { stop } from './view-scale.js';
import { progEv, chipEditor, markStrip } from './view-prog.js';
import { draw } from './app.js';
// Progression: one scheduler event per beat; one bar of count-in (always clicked) if st.pcount, then the chart,
// looped if st.ploop. Backing: a strum (bass and soft chord) or, with st.pmode 'arp', the chord tones as an arpeggio
// in eighth notes (arpNotes).
export function progPlay() {
  if (rt.P) {
    progStop();
    return;
  }
  const p = progEv();
  if (p.err) {
    $('perr').textContent = L('e_nochips');
    return;
  }
  stop();
  rt.PROG = p;
  chipEditor();
  rt.P = { b: st.pcount ? -st.bpb : 0, idx: -1, last: false };
  rt.P.sched = startScheduler({ lead: 0.12, step: progStep, show: progShow, done: progStop });
  if (!rt.P.sched) {
    rt.P = null;
    return;
  }
  syncPlay();
  markStrip();
}
function progStep(time) {
  const spb = 60 / st.pbpm,
    tot = rt.PROG.total,
    b = rt.P.b,
    pos = b < 0 ? -1 : b % tot;
  if (b >= tot && !st.ploop) return null;
  if (b < 0) clickAt(time, b === -st.bpb);
  else if (st.pclick) clickAt(time, pos % st.bpb === 0);
  if (st.pback && b >= 0)
    rt.PROG.events.forEach(e => {
      if (e.start < pos || e.start >= pos + 1) return;
      const t0 = time + (e.start - pos) * spb;
      if (st.pmode === 'arp')
        arpNotes(e.c, Math.max(1, Math.round(e.beats * 2))).forEach((m, j) => pluck(m, t0 + (j * spb) / 2));
      else backAt(t0, e.c, e.beats * spb);
    });
  rt.P.b++;
  return { dur: spb, mark: { b, spb } };
}
function progShow(mk, now, t) {
  if (mk.b < 0) {
    $('pstat').textContent = L('countin', { a: mk.b + st.bpb + 1, b: st.bpb });
    return;
  }
  const pos = (mk.b % rt.PROG.total) + Math.min(0.999, (now - t) / mk.spb);
  const i = rt.PROG.events.findIndex(e => pos >= e.start && pos < e.start + e.beats);
  if (i < 0) return;
  const e = rt.PROG.events[i],
    last = e.start + e.beats - pos <= 1 && rt.PROG.events.length > 1;
  $('pstat').textContent = L('barbeat', {
    a: Math.floor(pos / st.bpb) + 1,
    b: rt.PROG.bars,
    c: Math.floor(pos % st.bpb) + 1,
  });
  if (i !== rt.P.idx || last !== rt.P.last) {
    rt.P.idx = i;
    rt.P.last = last;
    markStrip();
    draw();
  }
  const card = document.querySelector('#bars .card[data-ci="' + i + '"] .pr');
  if (card) card.style.width = Math.round(((pos - e.start) / e.beats) * 100) + '%';
}
export function progStop() {
  if (rt.P) {
    const q = rt.P;
    rt.P = null;
    q.sched.stop();
  }
  syncPlay();
  $('pstat').textContent = idleText();
  markStrip();
  chipEditor();
  draw();
}
// The status line before Play: what will happen (count-in or not, loop or once).
export const idleText = () => L('pstat_idle' + (st.pcount ? '' : '_nc') + (st.ploop ? '' : '_once'));
$('pclick').onclick = () => {
  st.pclick = !st.pclick;
  save();
  toolbar(boxSw());
};
$('pcount').onclick = () => {
  st.pcount = !st.pcount;
  save();
  if (!rt.P) $('pstat').textContent = idleText();
  toolbar(boxSw());
};
$('pback').onclick = () => {
  st.pback = !st.pback;
  save();
  toolbar(boxSw());
};
