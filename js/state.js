// Neckster: the app state. Defaults, loading and mending the saved settings, saving them, and the flags of
// what is playing or being picked, which several parts of the page share.
import { chartChips, cagedWindows, pairJ, SC, PAR } from './music.js';
const CANON = chartChips('A | E | F#m | C#m | D | A | D | E', 4, 9, 'maj');
export const DEF = {
  lang: 'en',
  nn: 'abc',
  t: 9,
  sc: 'maj',
  view: 'run',
  lab: 'n', // the neck's labels: n note names, d intervals (the Degrees switch until December 2026), b both
  labn: 'd', // the last numeric label mode (d or b): where D goes from Notes
  ref: 'scale', // what the intervals are measured from: scale (the tonic) or chord (the current chord's root)
  start: 0,
  nps: 'auto',
  str: 4,
  cg: 0,
  cgd: 0, // a second box: its distance from the first (st.cg) among the shapes, -1 the one below...; 0 = one box
  mbox: false,
  rbox: false,
  dir: 'up',
  bpm: 72,
  chord: -1,
  rstyle: 'oct',
  b3: 'root', // Octave diagonal, pentatonics: the way up's strategy (root: as in the guide, next: next string)
  b3dn: null, // the way down's strategy (root: root + 2, next: root + 1); null: not chosen yet, follows b3
  rdir: 'up', // up, down or both (the way up, then back down in its own fingering)
  bhint: false, // the Both hint under the neck was seen (after a first Play in Both)
  loop: false,
  follow: true, // on a phone, the neck follows the note being heard in One string and Diagonal run (Follow)
  chips: CANON,
  csc: 'maj', // the chart's own key scale (maj, min, hmin): what its chips are read in; sc is the scale practised
  ct: 9, // the tonic the chart was opened in (Original key)
  bpb: 4,
  pbpm: 90,
  pclick: true,
  pback: true,
  ptones: false, // Progression: only the chord's notes (true) or the scale with the chord tones ringed
  pvoice: 'all', // voicing of the chords: all (every chord tone), caged, triad
  pset: 0, // triad strings: 0 = strings 1-3, 1 = 2-4, 2 = 3-5, 3 = 4-6
  pscbox: false, // Show containing scale boxes: with CAGED forms and the box off, outline the key's boxes that hold one
  pguide: false, // guide tones (3rd and 7th) and how they move to the next chord
  pnext: true, // the next chord's tones during the whole chord (false: on its last beat only)
  // Bend targets: off, cur (bends to the current chord), gold (Golden bend: the one bend into the next chord), both.
  // Neck map only turns them on and off (it always shows cur); bendm: the last mode that was not off, to come back to.
  bends: 'off',
  bendm: 'cur',
  pbox: false, // box overlay on in Progression
  ploop: true,
  pcount: true,
  pmode: 'chord',
  psel: 0,
  pview: '', // Progression: 'practice' or 'edit' once chosen (Edit chart, Back to practice); '' opens Practice
  pshared: '', // the name of a chart opened from a link and not saved (psel null)
  pbase: null, // a built-in preset: {id, bpb, bpm} when it was picked (presetModified)
  presets: [{ name: 'Christmas Canon', chips: CANON, bpb: 4, bpm: 90, t: 9, sc: 'maj' }],
};
export const st = Object.assign({}, DEF);
let loaded = DEF; // the saved state as found, before mending
try {
  const s = JSON.parse(localStorage.getItem('fretnav.v1') || 'null');
  if (s) Object.assign(st, (loaded = s));
  delete st.add; // the Added notes switch is gone: older saved states may still hold add: false
  delete st.chain; // the run chain is gone (December 2026): saved chains are dropped
  delete st.setup; // the setup panel (only in a preview, December 2026) is gone
  // Typed chord charts became chips (Roman numerals, December 2026): the chart and every saved preset are
  // turned into chips in their own key; one that does not parse is dropped.
  if (typeof st.chart === 'string' && !Array.isArray(s.chips))
    st.chips = chartChips(st.chart, st.bpb, st.t, st.sc) || [];
  delete st.chart;
  st.presets = (st.presets || [])
    .map(p => {
      if (Array.isArray(p.chips)) return p;
      const chips = chartChips(p.chart, p.bpb, p.t, p.sc);
      if (!chips) return null;
      const q = Object.assign({}, p, { chips });
      delete q.chart;
      return q;
    })
    .filter(Boolean);
} catch (e) {}
if (!Array.isArray(st.chips)) st.chips = CANON;
// Until 22 December 2026 the chart was read in the scale being practised: an older state keeps the chords it had.
if (!loaded.csc) {
  const p = st.presets[st.psel];
  st.csc = SC[st.sc] ? SC[st.sc].par : 'maj';
  st.ct = p ? p.t : st.t;
  // the first preset's name held its key, which stayed wrong once transposed
  const old = st.presets.find(x => x.name === 'Christmas Canon (A major)');
  if (old && !st.presets.some(x => x.name === 'Christmas Canon')) old.name = 'Christmas Canon';
}
if (!PAR[st.csc]) st.csc = 'maj';
if (!Number.isInteger(st.ct) || st.ct < 0 || st.ct > 11) st.ct = st.t;
if (st.pview !== 'edit' && st.pview !== 'practice') st.pview = '';
if (st.pvoice === 'arp') st.pvoice = 'all'; // the Arpeggio voicing was removed (December 2026)
// a run direction or strategy this version does not know (a saved state edited by hand, or from a newer version)
if (!['up', 'down', 'both'].includes(st.rdir)) st.rdir = 'up';
if (st.b3 !== 'next') st.b3 = 'root';
// the neck's labels (older states hold lab 'n' or 'd': Degrees off or on, measured from the tonic)
if (!['n', 'd', 'b'].includes(st.lab)) st.lab = 'n';
if (st.labn !== 'b') st.labn = 'd';
// Bend targets were on or off (22 December 2026, preview only) before Golden bend
if (st.bends === true) st.bends = 'cur';
if (!['off', 'cur', 'gold', 'both'].includes(st.bends)) st.bends = 'off';
if (!['cur', 'gold', 'both'].includes(st.bendm)) st.bendm = 'cur';
if (st.pscbox !== true) st.pscbox = false;
if (st.ref !== 'chord') st.ref = 'scale';
if (st.b3dn !== null && st.b3dn !== 'root' && st.b3dn !== 'next') st.b3dn = null;
// the box's extensions (December 2026) were replaced by a second box (Add box) on 19 Dec 2026: their settings go
for (const k of ['mbxl', 'mbxr', 'rbxl', 'rbxr', 'pbxl', 'pbxr', 'bxhint']) delete st[k];
delete st.bxl;
delete st.bxr;
// two boxes: a saved pair that is not valid (malformed, or past the end of the neck) loads as one box
try {
  const n = SC[st.sc] ? cagedWindows(st.t, st.sc).length : 0;
  if (pairJ(n, Math.max(0, Math.min(st.cg | 0, n - 1)), st.cgd) == null) st.cgd = 0;
} catch (e) {
  st.cgd = 0;
}
delete st.pos; // the old "Box from fret" slider, replaced by the CAGED shapes (st.cg)
if (st.view === 'pos') Object.assign(st, { view: 'map', mbox: true }); // the Box view became Neck map with the box on
// Writes the state (or s, before it becomes the state). False when the browser refused (full, or storage blocked).
export function save(s = st) {
  try {
    localStorage.setItem('fretnav.v1', JSON.stringify(s));
    return true;
  } catch (e) {
    return false;
  }
}
// Not saved. playing: a run, string or box plays (R: its scheduler and steps); cur: the note just heard [s, f];
// P: the progression plays (its scheduler and position); PROG: the progression's events; progSel: the chord shown;
// edit: the chip open in the chip editor, or -1; picking: pick mode (the run start); leg, runnote: see below.
export const rt = {
  playing: false,
  R: null,
  cur: null,
  P: null,
  PROG: null,
  progSel: 0,
  edit: -1,
  picking: false,
  leg: null, // Both directions, while playing: the way being played ('up' or 'down'), the other is dimmed
  runnote: '', // Diagonal run: why the last choice was refused (until the next change)
  // Bend targets as last drawn: {c: the chord, list: the cues, filter: Chord tones only hides them all, gold: null or
  // the Golden bend: {c, next: the two chords, same, list: candidates, box, key, due: its time has come, pick}}
  bends: null,
  // Progression, as last drawn, for the legend and the line above it: {boxes: the scale boxes outlined with the box off,
  // slots: the most box letters any chord of the chart needs, gap: why the chord shows its tones instead of a shape
  // ('' or shapeGap), c: that chord, gaps: [gap, chord] of every chord of the chart with one}
  shapes: null,
  gold: null, // the Golden bend's winner {key, k}: kept until the change of chord while it stays in view
  pairp: null, // a box's ear being dragged: the boxes shown {cg, cgd}, not saved yet
};
