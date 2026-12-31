// Neckster: Progression playback: one scheduler event per beat, count-in, click and backing.
import { arpNotes, progFrom, progBeat, goldenBeats } from './music.js';
import { pluck, clickAt, backAt, startScheduler } from './audio.js';
import { $ } from './ui-kit.js';
import { st, save, rt } from './state.js';
import { L } from './i18n.js';
import { syncPlay, toolbar } from './toolbar.js';
import { boxSw } from './box.js';
import { stop } from './view-scale.js';
import { progEv, markStrip, renderStrip } from './view-prog.js';
import { draw } from './app.js';
import { progStart } from './pan.js';
import { practicePlay, practiceTick } from './prog-practice.js';
// Progression: one scheduler event per beat; one bar of count-in (always clicked) if st.pcount, then the chart,
// looped if st.ploop. It starts on the selected chip (rt.progSel); the loop goes back to the first chord. Stop
// selects the chord that was playing. Backing: a strum (bass and soft chord) or, with st.pmode 'arp', the chord tones as an arpeggio
// in eighth notes (arpNotes).
export function progPlay() {
  if (rt.P) {
    progStop();
    return;
  }
  const p = progEv();
  if (p.err) {
    $('perr').textContent = L('pp_nochips');
    return;
  }
  stop();
  hushChip();
  rt.PROG = p;
  rt.P = {
    b: st.pcount ? -st.bpb : 0,
    from: progFrom(p.events, rt.progSel),
    first: p.events[rt.progSel] ? rt.progSel : 0,
    idx: -1,
    last: false,
    gold: false,
    held: null,
  };
  practicePlay();
  progStart();
  rt.P.sched = startScheduler({ lead: 0.12, step: progStep, show: progShow, done: () => progStop(true) });
  if (!rt.P.sched) {
    rt.P = null;
    return;
  }
  syncPlay();
  markStrip();
  // the Golden bend waits for its chord: gone during the count-in
  if (st.pcount && rt.bends && rt.bends.gold) draw();
}
// The backing of chord event e from audio time t0: a strum (bass and soft chord) or, with st.pmode 'arp', its
// arpeggio in eighth notes, over its beats (spb: seconds per beat). The strum fades over the chord's whole length, so
// long chords never leave a silence (Maciej, 29 Dec 2026); it returns the function that moves its end (backAt).
function backing(e, t0, spb) {
  if (st.pmode === 'arp')
    arpNotes(e.c, Math.max(1, Math.round(e.beats * 2))).forEach((m, j) => pluck(m, t0 + (j * spb) / 2));
  else return backAt(t0, e.c, e.beats * spb);
  return null;
}
// A chord heard by a tap, while nothing plays (a chip, the Practice strip, Chords in the key): a short sound, the same
// length whatever its beats and the tempo (Maciej, 30 Dec 2026). The strum lasts TAP seconds and fades to TAP_LEFT of
// its level; with st.pmode 'arp', the chord tones once from the root up to the octave, one every TAP_STEP seconds.
// A new tap, or Play, stops the one still sounding.
const TAP = 1.5,
  TAP_LEFT = 0.05,
  TAP_STEP = 0.15;
let heard = null;
// Lets go of that chord: another view or key, None in Chords in the key, or a run that starts.
export function hushChip() {
  if (heard) heard.stop();
}
export function soundChip(c) {
  hushChip();
  let once = true;
  heard = startScheduler({
    lead: 0.02,
    step: t => {
      if (!once) return null;
      once = false;
      if (st.pmode === 'arp') {
        const up = arpNotes(c, 12);
        up.slice(0, up.indexOf(Math.max(...up)) + 1).forEach((m, j) => pluck(m, t + j * TAP_STEP));
      } else backAt(t, c, TAP, TAP_LEFT);
      return { dur: TAP, mark: null };
    },
    show: () => {},
    done: () => (heard = null),
  });
}
function progStep(time) {
  const spb = 60 / st.pbpm,
    tot = rt.PROG.total,
    b = rt.P.b,
    pos = b < 0 ? -1 : progBeat(b, rt.P.from, tot, st.ploop);
  if (b >= 0 && pos < 0) return null;
  if (b < 0) clickAt(time, b === -st.bpb);
  else if (st.pclick) clickAt(time, pos % st.bpb === 0);
  if (st.pback && b >= 0)
    rt.PROG.events.forEach(e => {
      if (e.start >= pos + 1 || e.start + e.beats <= pos) return;
      // the chord held: it still ends with its last beat when the tempo has changed since it started
      if (e.start < pos) {
        if (rt.P.held) rt.P.held(time, time + (e.start + e.beats - pos) * spb);
      } else rt.P.held = backing(e, time + (e.start - pos) * spb, spb);
    });
  rt.P.b++;
  return { dur: spb, mark: { b, pos, spb } };
}
function progShow(mk, now, t) {
  if (mk.b < 0) {
    $('pstat').textContent = L('countin', { a: mk.b + st.bpb + 1, b: st.bpb });
    practiceTick(null, { a: mk.b + st.bpb + 1, b: st.bpb });
    return;
  }
  const pos = mk.pos + Math.min(0.999, (now - t) / mk.spb);
  const i = rt.PROG.events.findIndex(e => pos >= e.start && pos < e.start + e.beats);
  if (i < 0) return;
  const e = rt.PROG.events[i],
    left = e.start + e.beats - pos,
    last = left <= 1 && rt.PROG.events.length > 1,
    gold = left <= goldenBeats(e.beats, 60 / mk.spb); // time to prepare the Golden bend
  $('pstat').textContent = L('barbeat', {
    a: Math.floor(pos / st.bpb) + 1,
    b: rt.PROG.bars,
    c: Math.floor(pos % st.bpb) + 1,
  });
  if (i !== rt.P.idx || last !== rt.P.last || gold !== rt.P.gold) {
    rt.P.idx = i;
    rt.P.last = last;
    rt.P.gold = gold;
    markStrip();
    draw();
  }
  const card = document.querySelector('#bars .card[data-ci="' + i + '"] .pr');
  if (card) card.style.width = Math.round(((pos - e.start) / e.beats) * 100) + '%';
  practiceTick(pos);
}
// ended: the chart came to its end (no loop): the selection stays where Play started.
export function progStop(ended) {
  if (rt.P) {
    const q = rt.P;
    rt.P = null;
    // Stop: the chord that was playing becomes the selected one, so Play starts from it again
    if (ended !== true && q.idx >= 0 && rt.PROG && rt.PROG.events[q.idx]) rt.progSel = q.idx;
    q.sched.stop();
  }
  syncPlay();
  renderStrip();
  $('pstat').textContent = idleText();
  draw();
}
// The status line before Play: what will happen (count-in or not, loop or once), or from the second chord on, where
// Play starts. One line either way: a tap that selects a chord must not move the chords under a finger.
export const idleText = () =>
  st.chips.length === 0
    ? L('pstat_empty', { m: L('bpb_chip', { n: st.bpb }) })
    : rt.progSel > 0 && rt.PROG && rt.PROG.events[rt.progSel]
      ? L('pfrom', { n: rt.progSel + 1 })
      : L('pstat_idle' + (st.pcount ? '' : '_nc') + (st.ploop ? '' : '_once'));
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
  if (!st.pback && rt.P) rt.P.sched.hush();
  toolbar(boxSw());
};
