// Neckster: the music model. Pure functions, no DOM access, so the tests can import it.
// Strings: index 0 = high e ... 5 = low E (OPEN, MIDI numbers). Frets 0..FMAX.
export const OPEN = [64, 59, 55, 50, 45, 40],
  SNAME = ['e', 'B', 'G', 'D', 'A', 'E'];
export const LET = ['C', 'D', 'E', 'F', 'G', 'A', 'B'],
  LPC = [0, 2, 4, 5, 7, 9, 11];
export const TON = [
  ['C'],
  ['C#', 'Db'],
  ['D'],
  ['Eb', 'D#'],
  ['E'],
  ['F'],
  ['F#', 'Gb'],
  ['G'],
  ['Ab', 'G#'],
  ['A'],
  ['Bb', 'A#'],
  ['B'],
];
export const PAR = { maj: [0, 2, 4, 5, 7, 9, 11], min: [0, 2, 3, 5, 7, 8, 10], hmin: [0, 2, 3, 5, 7, 8, 11] };
export const DEGN = {
  maj: ['1', '2', '3', '4', '5', '6', '7'],
  min: ['1', '2', 'b3', '4', '5', 'b6', 'b7'],
  hmin: ['1', '2', 'b3', '4', '5', 'b6', '7'],
};
// Every scale the app offers, in the order of the Scale or mode picker. A new scale also needs
// sc_, scl_ and scs_ names in both text tables (js/strings.js); the tests check this.
// fam: the group the scale is listed under in the Scale or mode picker (FAM gives the groups' order; a group's
// name is fam_<fam> in the text tables; an empty group is not shown).
export const SC = {
  maj: { name: 'major', par: 'maj', idx: [0, 1, 2, 3, 4, 5, 6], core: [0, 1, 2, 4, 5], fam: 'dia' },
  min: { name: 'natural minor', par: 'min', idx: [0, 1, 2, 3, 4, 5, 6], core: [0, 2, 3, 4, 6], fam: 'dia' },
  hmin: { name: 'harmonic minor', par: 'hmin', idx: [0, 1, 2, 3, 4, 5, 6], core: [0, 2, 3, 4], fam: 'dia' },
  Mpent: { name: 'major pentatonic', par: 'maj', idx: [0, 1, 2, 4, 5], core: [0, 1, 2, 4, 5], fam: 'pent' },
  mpent: { name: 'minor pentatonic', par: 'min', idx: [0, 2, 3, 4, 6], core: [0, 2, 3, 4, 6], fam: 'pent' },
};
export const FAM = ['dia', 'mode', 'pent'];
export const FMAX = 22;
// Note names: 'abc' (letters) or 'solf' (solfège). Set with setNoteNames().
export let NN = 'abc';
export function setNoteNames(v) {
  NN = v === 'solf' ? 'solf' : 'abc';
}
export const SOLF = { C: 'Do', D: 'Ré', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si' };
export const pretty = n =>
  (NN === 'solf' ? SOLF[n[0]] : n[0]) +
  n.slice(1).replace(/##/g, '𝄪').replace(/bb/g, '𝄫').replace(/#/g, '♯').replace(/b/g, '♭');
export const prettyD = d => d.replace('b', '♭');
// The 7 names of the parent scale (par: maj, min or hmin) of pitch class t, with the tonic spelled cand.
function spellAs(t, par, cand) {
  const li = LET.indexOf(cand[0]);
  return PAR[par].map((iv, k) => {
    const pc = (t + iv) % 12,
      L = (li + k) % 7,
      a = ((pc - LPC[L] + 18) % 12) - 6;
    return LET[L] + (a > 0 ? '#'.repeat(a) : 'b'.repeat(-a));
  });
}
const accs = n => n.length - 1;
// Why spell() chose its tonic, as a list of [criterion, value] per candidate (for the tests and the PR list):
// (1) fewest double sharps or flats in the scale, (2) fewest accidentals in the scale, (3) fewest in the
// key signature (a pentatonic follows its parent major or natural minor key), (4) the first spelling in TON.
export function spellScores(t, sc) {
  const s = SC[sc];
  return TON[t].map(cand => {
    const names = spellAs(t, s.par, cand),
      used = s.idx.map(i => names[i]);
    return {
      cand,
      names,
      score: [
        used.filter(n => accs(n) > 1).length,
        used.reduce((a, n) => a + accs(n), 0),
        names.reduce((a, n) => a + accs(n), 0),
      ],
    };
  });
}
// The note names of scale sc (a key of SC) on tonic t: the 7 names of its parent scale, in order.
// Harmonic minor always keeps the tonic of natural minor (G♯ harmonic minor with F𝄪, not A♭).
export function spell(t, sc) {
  if (SC[sc].par === 'hmin') return spellAs(t, 'hmin', spell(t, 'min')[0]);
  let best = null;
  for (const c of spellScores(t, sc)) {
    const k = best && c.score.findIndex((v, i) => v !== best.score[i]);
    if (!best || (k >= 0 && c.score[k] < best.score[k])) best = c;
  }
  return best.names;
}
// The name of the tonic button for pitch class t in scale sc.
export const tonicName = (t, sc) => spell(t, sc)[0];
// The scale that spells the tonic in state st: in Progression the chart's own key (st.csc), so the chart, the neck and
// the header agree (A♭ minor pentatonic over an A♭ blues, not G♯); elsewhere the scale being practised.
export const tonicScale = st => (st.view === 'prog' && st.csc && st.chips && st.chips.length ? st.csc : st.sc);
// ---- Intervals (the neck's labels: Intervals or Both) ----
// Simple intervals within one octave, written like the scale degrees: 1 2 ♭3 3 4 ♯4 ♭5 5 ♭6 6 ♭7 7 (raw: b and #,
// shown with prettyIv). Octaves and compound intervals reduce to 1 to 7 (a 9th is a 2); the major or perfect
// interval of each number is the benchmark, in minor keys too.
// Fallback when only pitch classes are known, by semitones above the reference: 0..11.
export const IVFB = ['1', 'b2', '2', 'b3', '3', '4', 'b5', '5', 'b6', '6', 'b7', '7'];
// The interval from the note named r up to the note named n (letters, # and b): the number counts letters from r
// (r is 1), the accidental compares the semitones with the major or perfect interval of that number. F♯ from C is
// ♯4, G♭ from C is ♭5. More than two semitones off (a spelling no musician would use): the fallback.
export function ivName(r, n) {
  const k = (LET.indexOf(n[0]) - LET.indexOf(r[0]) + 7) % 7,
    semi = (pcOf(n) - pcOf(r) + 12) % 12,
    d = ((semi - LPC[k] + 18) % 12) - 6;
  if (Math.abs(d) > 2) return IVFB[semi];
  return (d > 0 ? '#'.repeat(d) : 'b'.repeat(-d)) + (k + 1);
}
export const prettyIv = x => x.replace(/bb/g, '𝄫').replace(/b/g, '♭').replace(/#/g, '♯');
// The label of pitch class pc on the neck, as an interval (raw), in model m.
//   ref: the chord whose root is 1 (Chord root and a current chord), or null (the scale tonic is 1);
//   shown: the chord whose tones are ringed (it spells chord tones outside the scale), or null.
// Scale tonic: a scale note keeps its degree (m.deg, as the Scale degrees table); another pitch is measured from
// the tonic by its spelling. Chord root: a tone of that chord keeps its place in the chord's formula (E7: G♯ is 3,
// D is ♭7); another pitch is measured from the chord's root by its spelling. A pitch with no known spelling uses
// IVFB. Membership and visibility are decided elsewhere: this only names what is drawn.
export function ivLabel(pc, m, ref, shown) {
  const d = m.deg[pc];
  if (!ref && d) return d.dn;
  if (ref && ref.iv && ref.iv[pc]) return ref.iv[pc];
  const root = ref ? ref.rname : m.names[0],
    name = d ? d.name : (ref && ref.raw && ref.raw[pc]) || (shown && shown.raw && shown.raw[pc]) || null;
  return name ? ivName(root, name) : IVFB[(pc - pcOf(root) + 12) % 12];
}
export function model(st) {
  const s = SC[st.sc],
    par = PAR[s.par],
    names = spellAs(st.t, s.par, tonicName(st.t, tonicScale(st))),
    dn = DEGN[s.par],
    deg = {};
  s.idx.forEach(i => {
    const pc = (st.t + par[i]) % 12;
    deg[pc] = { i, name: names[i], dn: dn[i], role: i === 0 ? 'root' : s.core.includes(i) ? 'core' : 'add' };
  });
  const RN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'],
    chords = [];
  for (let i = 0; i < 7; i++) {
    const r = par[i],
      th = par[(i + 2) % 7] + (i + 2 > 6 ? 12 : 0),
      fi = par[(i + 4) % 7] + (i + 4 > 6 ? 12 : 0),
      a = th - r,
      b = fi - r;
    const q =
      a === 4 && b === 7 ? '' : a === 3 && b === 7 ? 'm' : a === 3 && b === 6 ? '°' : a === 4 && b === 8 ? '+' : '?';
    let rn = q === 'm' || q === '°' ? RN[i].toLowerCase() : RN[i];
    if (q === '°' || q === '+') rn += q;
    const ks = [i, (i + 2) % 7, (i + 4) % 7],
      pcs = ks.map(k => (st.t + par[k]) % 12),
      nm = {},
      raw = {},
      iv = {};
    ks.forEach((k, j) => {
      nm[pcs[j]] = pretty(names[k]);
      raw[pcs[j]] = names[k];
      iv[pcs[j]] = ivName(names[i], names[k]);
    });
    chords.push({
      rn,
      name: pretty(names[i]) + q,
      sym: pretty(names[i]) + q,
      root: pcs[0],
      rname: names[i],
      pcs,
      nm,
      raw,
      iv,
      notes: ks.map(k => pretty(names[k])),
    });
  }
  return { s, par, names, dn, deg, chords };
}
export const QM = {
  '': [0, 4, 7],
  M: [0, 4, 7],
  maj: [0, 4, 7],
  m: [0, 3, 7],
  min: [0, 3, 7],
  '-': [0, 3, 7],
  7: [0, 4, 7, 10],
  maj7: [0, 4, 7, 11],
  M7: [0, 4, 7, 11],
  m7: [0, 3, 7, 10],
  min7: [0, 3, 7, 10],
  mmaj7: [0, 3, 7, 11],
  m7b5: [0, 3, 6, 10],
  dim: [0, 3, 6],
  '°': [0, 3, 6],
  o: [0, 3, 6],
  dim7: [0, 3, 6, 9],
  aug: [0, 4, 8],
  '+': [0, 4, 8],
  sus: [0, 5, 7],
  sus4: [0, 5, 7],
  sus2: [0, 2, 7],
  '7sus4': [0, 5, 7, 10],
  5: [0, 7],
  6: [0, 4, 7, 9],
  m6: [0, 3, 7, 9],
  9: [0, 4, 7, 10, 14],
  add9: [0, 4, 7, 14],
  madd9: [0, 3, 7, 14],
};
export const OFF = { 0: 0, 1: 1, 2: 1, 3: 2, 4: 2, 5: 3, 6: 4, 7: 4, 8: 4, 9: 5, 10: 6, 11: 6 };
export const accOf = a => (a === '#' || a === '♯' ? 1 : a === 'b' || a === '♭' ? -1 : 0);
// A note name (letters, # and b) to its pitch class.
export const pcOf = n => (LPC[LET.indexOf(n[0])] + [...n.slice(1)].reduce((a, c) => a + accOf(c), 0) + 120) % 12;
// The chord of quality q (a key of QM) on the root named rn (e.g. 'F#'), each note spelled from the root's
// letter; bassName: the bass of a slash chord, or null.
export function buildChord(rn, q, bassName) {
  const ivs = QM[q];
  if (!ivs) return null;
  const li = LET.indexOf(rn[0]),
    root = pcOf(rn),
    pcs = [],
    nm = {},
    raw = {},
    ivm = {},
    notes = [];
  ivs.forEach(iv => {
    const pc = (root + iv) % 12,
      L = (li + OFF[iv % 12]) % 7,
      a = ((pc - LPC[L] + 18) % 12) - 6,
      r = LET[L] + (a > 0 ? '#'.repeat(a) : 'b'.repeat(-a)),
      n = pretty(r);
    if (!pcs.includes(pc)) {
      pcs.push(pc);
      nm[pc] = n;
      raw[pc] = r;
      // the chord's own formula: a diminished seventh chord's 9 semitones are its 𝄫7 (spelled as a 6th here)
      ivm[pc] = q === 'dim7' && iv === 9 ? 'bb7' : ivName(rn, r);
      notes.push(n);
    }
  });
  let bass = null,
    tones = pcs.length;
  if (bassName) {
    bass = pcOf(bassName);
    if (!pcs.includes(bass)) {
      pcs.push(bass);
      nm[bass] = pretty(bassName);
      raw[bass] = bassName;
      notes.push(nm[bass]);
    }
  }
  return {
    sym: pretty(rn) + (QS[q] ?? q) + (bassName ? '/' + pretty(bassName) : ''),
    root,
    rname: rn,
    pcs,
    nm,
    raw,
    iv: ivm,
    notes,
    bass,
    q,
    tones,
  };
}
export function parseChord(tok) {
  const r = /^([A-G])([#b♯♭]?)([^/]*)(?:\/([A-G])([#b♯♭]?))?$/.exec(tok);
  if (!r) return null;
  const a = x => (x === '♯' ? '#' : x === '♭' ? 'b' : x || '');
  const c = buildChord(r[1] + a(r[2]), r[3], r[4] ? r[4] + a(r[5]) : null);
  if (c) c.sym = pretty(r[1] + a(r[2])) + r[3] + (r[4] ? '/' + pretty(r[4] + a(r[5])) : '');
  return c;
}
// Bars are separated by |. Dots count beats: in a bar with a dot (hold), each chord or dot is one beat ('A .' is two
// beats, 'G7 Bb . C' four). A bar of chords only fills the bar, shared equally ('A' is a whole bar, 'C G' in 4/4 two
// beats each), unless it is the last bar and closed by |: then each chord is one beat ('A |' is one beat).
const isHold = tk => tk === '.' || tk === '-' || tk === '%';
export function parseChart(text, bpb) {
  const src = String(text || '').trim();
  const bars = src
    .split('|')
    .map(x => x.trim())
    .filter(x => x.length);
  if (!bars.length) return { err: 'e_empty' };
  const closed = src.endsWith('|');
  const events = [];
  let beat = 0;
  for (let bi = 0; bi < bars.length; bi++) {
    const toks = bars[bi].split(/\s+/),
      count = (closed && bi === bars.length - 1) || toks.some(isHold),
      len = count ? 1 : bpb / toks.length;
    for (const tk of toks) {
      if (isHold(tk)) {
        if (!events.length) return { err: 'e_hold' };
        events[events.length - 1].beats += len;
      } else {
        const c = parseChord(tk);
        if (!c) return { err: 'e_bad', tok: tk };
        events.push({ c, start: beat, beats: len, bar: bi });
      }
      beat += len;
    }
  }
  return { events, total: beat, bars: bars.length };
}
// ---------- Progressions as chips (Roman numerals) ----------
// A chip is one chord of a progression: { d, a, q, b }.
//   d: scale degree 0..6 (of the scale's parent major or minor, so pentatonics have all 7);
//   a: chromatic shift of the root, -1 (♭), 0 or 1 (♯);
//   q: 'tri' (the triad of the scale on that degree), '7th' (its seventh chord), or a key of QM (any quality:
//      a chromatic chord);
//   b: beats.
// Chips follow the tonic and the chart's own key scale (st.csc: maj, min or hmin): ii in C major is Dm, in D major Em.
// That scale belongs to the chart. The scale being practised (st.sc) never changes the chords; only reharmonise(),
// asked for in Edit, reads the chart in another scale.
// How each quality is written after the root (chord symbol) and after the numeral.
export const QS = {
  '': '',
  m: 'm',
  dim: '°',
  aug: '+',
  sus2: 'sus2',
  sus4: 'sus4',
  5: '5',
  6: '6',
  m6: 'm6',
  7: '7',
  maj7: 'maj7',
  m7: 'm7',
  m7b5: 'm7♭5',
  dim7: '°7',
  mmaj7: 'm(maj7)',
  augmaj7: '+maj7',
  '7sus4': '7sus4',
  9: '9',
  add9: 'add9',
};
const QRN = { m7b5: 'ø7', mmaj7: '(maj7)', m: '', m7: '7', m6: '6', dim: '°', dim7: '°7' };
// Minor-sounding qualities: their numeral is written in lower case.
const QLOW = new Set(['m', 'dim', 'm6', 'm7', 'm7b5', 'dim7', 'mmaj7']);
// The qualities offered for a chromatic chip, in menu order.
export const QPICK = [
  '',
  'm',
  'dim',
  'aug',
  'sus2',
  'sus4',
  '6',
  'm6',
  '7',
  'maj7',
  'm7',
  'm7b5',
  'dim7',
  'mmaj7',
  '9',
  'add9',
];
QM.augmaj7 = [0, 4, 8, 11];
const TRI = { '4,7': '', '3,7': 'm', '3,6': 'dim', '4,8': 'aug' };
const SEV = {
  '4,7,11': 'maj7',
  '4,7,10': '7',
  '3,7,10': 'm7',
  '3,7,11': 'mmaj7',
  '3,6,10': 'm7b5',
  '3,6,9': 'dim7',
  '4,8,11': 'augmaj7',
};
// The quality (key of QM) of the triad or seventh chord on degree d of scale sc.
export function diaQ(sc, d, seventh) {
  const par = PAR[SC[sc].par],
    iv = k => (par[(d + k) % 7] - par[d] + 12) % 12;
  return seventh ? SEV[[iv(2), iv(4), iv(6)].join()] : TRI[[iv(2), iv(4)].join()];
}
// The quality of a chip (a key of QM).
export const chipQ = (ch, sc) =>
  ch.q === 'tri' ? diaQ(sc, ch.d, false) : ch.q === '7th' ? diaQ(sc, ch.d, true) : ch.q;
// The root name of a chip on tonic t (letters, # and b): the scale's name of degree d, moved by a.
export function chipRoot(ch, t, sc) {
  const n = spell(t, sc)[ch.d],
    acc = [...n.slice(1)].reduce((x, c) => x + accOf(c), 0) + (ch.a || 0);
  return n[0] + (acc > 0 ? '#'.repeat(acc) : 'b'.repeat(-acc));
}
// The Roman numeral of a chip: ♭ or ♯, the degree (lower case for minor and diminished chords), the quality.
export function chipRN(ch, sc) {
  const q = chipQ(ch, sc),
    RN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'][ch.d];
  return (ch.a < 0 ? '♭' : ch.a > 0 ? '♯' : '') + (QLOW.has(q) ? RN.toLowerCase() : RN) + (QRN[q] ?? QS[q] ?? q);
}
// The chord of a chip (like parseChord), with its numeral in rn.
export function chipChord(ch, t, sc) {
  const c = buildChord(chipRoot(ch, t, sc), chipQ(ch, sc), null);
  c.rn = chipRN(ch, sc);
  return c;
}
// The events of a list of chips: one per chip, with its start and length in beats; bars of bpb beats.
export function chipEvents(chips, t, sc, bpb) {
  if (!chips || !chips.length) return { err: 'e_empty' };
  const events = [];
  let beat = 0;
  chips.forEach((ch, i) => {
    events.push({ c: chipChord(ch, t, sc), start: beat, beats: ch.b, bar: Math.floor(beat / bpb), i });
    beat += ch.b;
  });
  return { events, total: beat, bars: Math.ceil(beat / bpb) };
}
// The chip of chord c (from parseChord) in the key of tonic t, scale sc: its degree, the ♭ or ♯ that its root
// needs, and 'tri' or '7th' when it is the scale's own chord. A slash chord loses its bass.
export function chordChip(c, t, sc, b) {
  const par = PAR[SC[sc].par],
    r = (c.root - t + 12) % 12;
  let d = par.indexOf(r),
    a = 0;
  if (d < 0) {
    d = par.indexOf((r + 1) % 12);
    a = -1;
  }
  if (d < 0) {
    d = par.indexOf((r + 11) % 12);
    a = 1;
  }
  const q = QALIAS[c.q] ?? c.q;
  const k = !a && q === diaQ(sc, d, false) ? 'tri' : !a && q === diaQ(sc, d, true) ? '7th' : q;
  return { d, a, q: k, b };
}
const QALIAS = {
  M: '',
  maj: '',
  min: 'm',
  '-': 'm',
  '°': 'dim',
  o: 'dim',
  '+': 'aug',
  sus: 'sus4',
  M7: 'maj7',
  min7: 'm7',
};
// A typed chord chart (parseChart) to chips; null when it does not parse.
export function chartChips(text, bpb, t, sc) {
  const p = parseChart(text, bpb);
  return p.err ? null : p.events.map(e => chordChip(e.c, t, sc, e.beats));
}
// The key scale of a chart typed as text (its events, from parseChart) on tonic t, only to name its chords (numerals,
// Triad or Seventh): the chart's own (csc), or the practised scale's parent (sc) when more of the chords belong to
// it. The chords themselves are the ones typed, either way.
export function typedKey(events, t, csc, sc) {
  const own = k => events.filter(e => !chromatic(chordChip(e.c, t, k, e.beats))).length,
    par = SC[sc].par;
  return own(par) > own(csc) ? par : csc;
}
// Whether a chip has its own root or quality (Chromatic in the editor), not the key's triad or seventh chord.
export const chromatic = ch => !!ch.a || (ch.q !== 'tri' && ch.q !== '7th');
// The chips read in another key scale (from, to: maj, min or hmin), on the same tonic. The key's own triads and
// sevenths become those of the new scale. A chromatic chord keeps its root and quality, or, with fit, becomes the new
// scale's triad or seventh chord: on its own root when the scale has it, else on the same degree.
export function reharmonise(chips, from, to, fit) {
  const A = PAR[from],
    B = PAR[to];
  return chips.map(c => {
    if (!chromatic(c)) return { ...c };
    const q = chipQ(c, from),
      r = A[c.d] + (c.a || 0),
      pc = (r + 12) % 12;
    if (fit) {
      const d = B.indexOf(pc),
        sev = q === 'dim7' || QM[q].some(x => x === 10 || x === 11);
      return { ...c, d: d < 0 ? c.d : d, a: 0, q: sev ? '7th' : 'tri' };
    }
    if (Math.abs(r - B[c.d]) <= 1) return { ...c, a: r - B[c.d], q };
    // more than a semitone from the same degree: the nearest name, the quality still written out
    const n = chordChip({ root: pc, q }, 0, to, c.b);
    return { ...c, d: n.d, a: n.a, q };
  });
}
// Semitones from tonic a to tonic b, the way Transpose counts them: -5 to +6.
export const shiftOf = (a, b) => ((b - a + 17) % 12) - 5;
// Built-in progressions, each in its own key scale (sc), whatever scale is being practised; picking one keeps the
// tonic. 'tri' and '7th' are the key's own chords; the others are written out (every chord of the blues is a dominant
// seventh, its V7 included; the minor cadence borrows its V7).
const ch = (d, q, b = 4, a = 0) => ({ d, a, q, b });
export const BUILTIN = [
  { id: 'iiVI', sc: 'maj', chips: [ch(1, '7th'), ch(4, '7th'), ch(0, '7th', 8)] },
  { id: 'IVviIV', sc: 'maj', chips: [ch(0, 'tri'), ch(4, 'tri'), ch(5, 'tri'), ch(3, 'tri')] },
  { id: 'IviiiV', sc: 'maj', chips: [ch(0, 'tri'), ch(5, 'tri'), ch(1, 'tri'), ch(4, 'tri')] },
  { id: 'blues', sc: 'maj', chips: [0, 0, 0, 0, 3, 3, 0, 0, 4, 3, 0, 4].map(d => ch(d, '7')) },
  { id: 'iiVi', sc: 'min', chips: [ch(1, '7th'), ch(4, '7'), ch(0, '7th', 8)] },
  { id: 'mblues', sc: 'min', chips: [0, 0, 0, 0, 3, 3, 0, 0, 4, 3, 0, 4].map(d => ch(d, '7th')) },
];
// Whether the progression in state s no longer matches its chosen preset (s.psel): a chord added, removed, edited,
// moved or re-timed, or another beats per bar or tempo. Chords are compared as they sound, each list in its own key
// scale (s.csc, the preset's sc): the scale being practised never counts. The tonic counts for the user's own ones, which
// hold their key; a built-in is a pattern in any key.
// A built-in preset also has s.pbase, the beats per bar and tempo it was picked with ({id, bpb, bpm}; without it,
// older states compare the chords only).
export const sameChips = (x, xs, y, ys) => {
  const k = (c, sc) => [c.d, PAR[SC[sc].par][c.d] + (c.a || 0), chipQ(c, sc), c.b].join();
  return x.length === y.length && x.every((c, i) => k(c, xs) === k(y[i], ys));
};
export function presetModified(s) {
  if (s.psel == null) return false;
  if (String(s.psel).startsWith('b:')) {
    const b = BUILTIN.find(x => 'b:' + x.id === s.psel);
    if (!b) return false;
    const base = s.pbase && s.pbase.id === s.psel ? s.pbase : null;
    return (!!base && (s.bpb !== base.bpb || s.pbpm !== base.bpm)) || !sameChips(s.chips, s.csc, b.chips, b.sc);
  }
  const p = s.presets[s.psel];
  if (!p) return false;
  return (
    s.t !== p.t ||
    s.bpb !== p.bpb ||
    s.pbpm !== p.bpm ||
    !sameChips(s.chips, s.csc, p.chips, p.sc) ||
    (!s.chips.length && s.csc !== SC[p.sc].par) // no chord to tell the key from
  );
}
// A name as it is compared with others: whatever its case, its spaces and the way its accents are encoded.
export const nameKey = n => n.normalize('NFKC').replace(/\s+/g, ' ').trim().toUpperCase().toLowerCase();
// base, or "base (2)", "base (3)"…: the first whose key is not among those taken.
export function freeName(base, taken) {
  const m = /^(.*\S) \((\d+)\)$/.exec(base),
    stem = m && taken.includes(nameKey(base)) ? m[1] : base;
  let n = base;
  for (let k = 2; taken.includes(nameKey(n)); k++) n = `${stem} (${k})`;
  return n;
}
// Turn a progression to plain letter chords for the chart text: bars of bpb beats, '.' holds a beat; a last bar of
// chords only that is shorter than bpb is closed by |, so parseChart gives back the same beats.
export function chipsChart(chips, t, sc, bpb) {
  const e = chipEvents(chips, t, sc, bpb);
  if (e.err) return '';
  const beats = [];
  e.events.forEach((ev, i) => {
    const n = Math.max(1, Math.round(ev.beats));
    for (let k = 0; k < n; k++) beats.push(k ? '.' : chipRoot(chips[i], t, sc) + chipQ(chips[i], sc));
  });
  const bars = [];
  for (let i = 0; i < beats.length; i += bpb) {
    const bar = beats.slice(i, i + bpb);
    if (bar.length === bpb && bar[0] !== '.' && bar.slice(1).every(x => x === '.')) bars.push(bar[0]);
    else if (bpb % 2 === 0 && bar.length === bpb && bar.every((x, k) => (k % (bpb / 2) ? x === '.' : x !== '.')))
      bars.push(bar[0] + ' ' + bar[bpb / 2]);
    else bars.push(bar.join(' ') + (bar.length < bpb && !bar.includes('.') ? ' |' : ''));
  }
  return bars.join(' | ');
}
export function startOpts(st) {
  const o = [];
  if (st.rdir === 'down') {
    [0, 1].forEach(s => {
      for (let f = FMAX; f >= 3; f--) if ((OPEN[s] + f) % 12 === st.t) o.push([s, f]);
    });
  } else {
    [5, 4].forEach(s => {
      for (let f = 0; f <= 12; f++) if ((OPEN[s] + f) % 12 === st.t) o.push([s, f]);
    });
  }
  return o;
}
export function trimTonic(st, out) {
  let last = out.length - 1;
  while (last > 0 && (OPEN[out[last][0]] + out[last][1]) % 12 !== st.t) last--;
  return last > 0 ? out.slice(0, last + 1) : out;
}
// Where the hand must shift. The hand covers HAND + 1 frets (one finger per fret and a one-fret
// stretch); the fretted notes since the last shift must fit in that span. When the next note does
// not fit, the hand shifts: by sliding into it when it is on the same string as the note before
// (slide flag set), else by moving as it crosses to the new string. A slide already set by the
// layout (into a root, going up) is a shift too. Open strings need no finger.
export const HAND = 4;
export function markSlides(path) {
  let lo = Infinity,
    hi = -Infinity;
  return path.map((n, i) => {
    const [s, f] = n;
    if (f === 0) return [s, f, false];
    const over = Math.max(hi, f) - Math.min(lo, f) > HAND,
      slide = !!n[2] || (over && i > 0 && path[i - 1][0] === s);
    if (slide || over) lo = hi = f;
    else {
      lo = Math.min(lo, f);
      hi = Math.max(hi, f);
    }
    return [s, f, slide];
  });
}
export function runFree(st, m, s0) {
  const maxN = st.nps === 'auto' ? (m.s.idx.length === 7 ? 4 : 3) : +st.nps;
  const pcs = Object.keys(m.deg).map(Number),
    inS = x => pcs.includes(((x % 12) + 12) % 12);
  const nextUp = x => {
    let y = x + 1;
    while (!inS(y)) y++;
    return y;
  };
  let s = s0[0],
    midi = OPEN[s] + s0[1],
    first = s0[1],
    cnt = 1;
  const out = [[s, s0[1]]];
  for (;;) {
    const nm = nextUp(midi),
      f = nm - OPEN[s];
    if (cnt < maxN && f - first <= 5 && f <= FMAX) {
      out.push([s, f]);
      midi = nm;
      cnt++;
      continue;
    }
    if (s === 0) break;
    s--;
    const f2 = nm - OPEN[s];
    if (f2 < 0 || f2 > FMAX) break;
    out.push([s, f2]);
    midi = nm;
    first = f2;
    cnt = 1;
  }
  return markSlides(trimTonic(st, out));
}
// Octave diagonal: each octave of the root on two strings; octaves step up two strings
// (+2 frets, +3 when landing on B or high e); the note before each new root is played
// on the new root's string, just behind it, and slides into the root.
export function runOct(st, m, s0) {
  const ivs = m.s.idx.map(i => m.par[i]),
    n = ivs.length,
    lowN = Math.ceil((n - 1) / 2),
    R0 = OPEN[s0[0]] + s0[1],
    out = [];
  // a note that would fall below the nut (or past the last fret) moves to the neighbouring string
  const put = (s, x) => {
    let f = x - OPEN[s];
    if (f < 0 && s < 5 && x - OPEN[s + 1] <= FMAX) {
      s++;
      f = x - OPEN[s];
    } else if (f > FMAX && s > 0 && x - OPEN[s - 1] >= 0) {
      s--;
      f = x - OPEN[s];
    }
    if (f < 0 || f > FMAX) return false;
    const p = out[out.length - 1];
    out.push([s, f, !!p && p[0] === s && (OPEN[s] + f) % 12 === st.t && f - p[1] <= 3]);
    return true;
  };
  for (let k = 0; ; k++) {
    const sk = s0[0] - 2 * k,
      root = R0 + 12 * k;
    if (sk < 0) break;
    if (sk - 1 < 0) {
      put(sk, root);
      break;
    }
    const hasNext = sk - 2 >= 0;
    let ok = true;
    const lowK = st.b3 === 'next' && n === 5 && k > 0 ? 1 : lowN;
    for (let j = 0; j < n && ok; j++) {
      const x = root + ivs[j];
      ok = put(j < lowK ? sk : j < n - 1 || !hasNext ? sk - 1 : sk - 2, x);
    }
    if (!ok) break;
    if (!hasNext) {
      put(sk - 1, root + 12);
      break;
    }
  }
  return markSlides(trimTonic(st, out));
}
// Octave diagonal, going down: start on a root on the high e (or B) string; the roots step down
// two strings at a time (octave shapes). Each octave: the root string takes the root and the next
// notes down, the next string the rest; the next root starts the next pair. Even split
// (3+2 pentatonic, 4+3 seven-note); with the 'next string' option the later pentatonic octaves use 2+3.
export function runOctDn(st, m, s0) {
  const ivs = m.s.idx.map(i => m.par[i]),
    n = ivs.length,
    dn = [0].concat(
      ivs
        .slice(1)
        .reverse()
        .map(v => v - 12),
    ),
    R0 = OPEN[s0[0]] + s0[1],
    out = [];
  const put = (s, x) => {
    if (s > 5) return false;
    let f = x - OPEN[s];
    if (f > FMAX && s > 0 && x - OPEN[s - 1] >= 0) {
      s--;
      f = x - OPEN[s];
    } else if (f < 0 && s < 5) {
      s++;
      f = x - OPEN[s];
    }
    if (f < 0 || f > FMAX) return false;
    out.push([s, f, false]);
    return true;
  };
  for (let k = 0; ; k++) {
    const sk = s0[0] + 2 * k,
      root = R0 - 12 * k;
    if (sk + 1 > 5) {
      put(sk, root);
      break;
    }
    const hi = k > 0 && st.b3 === 'next' && n === 5 ? 2 : Math.ceil(n / 2);
    let ok = true;
    for (let j = 0; j < n && ok; j++) ok = put(j < hi ? sk : sk + 1, root + dn[j]);
    if (!ok) break;
    if (sk + 2 > 5) {
      put(sk + 1, root - 12);
      break;
    }
  }
  return markSlides(trimTonic(st, out));
}
// Free, going down: mirror of runFree.
export function runFreeDn(st, m, s0) {
  const maxN = st.nps === 'auto' ? (m.s.idx.length === 7 ? 4 : 3) : +st.nps;
  const pcs = Object.keys(m.deg).map(Number),
    inS = x => pcs.includes(((x % 12) + 12) % 12);
  const nextDn = x => {
    let y = x - 1;
    while (!inS(y)) y--;
    return y;
  };
  let s = s0[0],
    midi = OPEN[s] + s0[1],
    first = s0[1],
    cnt = 1;
  const out = [[s, s0[1]]];
  for (;;) {
    const nm = nextDn(midi),
      f = nm - OPEN[s];
    if (cnt < maxN && first - f <= 5 && f >= 0) {
      out.push([s, f]);
      midi = nm;
      cnt++;
      continue;
    }
    if (s === 5) break;
    s++;
    const f2 = nm - OPEN[s];
    if (f2 < 0 || f2 > FMAX) break;
    out.push([s, f2]);
    midi = nm;
    first = f2;
    cnt = 1;
  }
  return markSlides(trimTonic(st, out));
}
// The settings of one leg: the run direction and its own strategy (st.b3 going up, st.b3dn going down; a down
// strategy never chosen follows st.b3, as before both were kept apart).
export function legSt(st, dir, b3dn) {
  const b3 = dir === 'down' ? (b3dn ?? st.b3dn ?? st.b3) : st.b3;
  return Object.assign({}, st, { rdir: dir, b3: b3 === 'next' ? 'next' : 'root' });
}
// One leg: up from a root on string 6 or 5, down from a root on string 1 or 2 (st.start), or from the note s0.
export function runLeg(st, m, dir, s0) {
  const ls = legSt(st, dir);
  if (!s0) {
    const opts = startOpts(ls);
    s0 = opts[Math.min(st.start, opts.length - 1)];
  }
  if (!s0) return [];
  if (dir === 'down') return st.rstyle === 'free' ? runFreeDn(ls, m, s0) : runOctDn(ls, m, s0);
  return st.rstyle === 'free' ? runFree(ls, m, s0) : runOct(ls, m, s0);
}
// Both directions (st.rdir 'both'): the run up from the start (the low end, st.start in the up options), then a run
// down in its own fingering from the high note the ascent reached back to the very note it started on (same string,
// same fret). The descent is cut there. It is only valid when its pitches are the ascent's in reverse, so the
// turn and the end need no jump. {up, down, ok, why, same}: why 'noup' (no run), 'nojoin' (the way down does not come
// back to the starting position); same: the descent is the ascent played backwards on the same notes.
export function dualRun(st, m, b3dn) {
  const s = b3dn ? Object.assign({}, st, { b3dn }) : st,
    up = runLeg(s, m, 'up');
  if (up.length < 2) return { up, down: [], ok: false, why: 'noup', same: false };
  const top = up[up.length - 1],
    raw = runLeg(s, m, 'down', [top[0], top[1]]),
    j = raw.findIndex((n, i) => i > 0 && n[0] === up[0][0] && n[1] === up[0][1]),
    down = j > 0 ? raw.slice(0, j + 1) : [],
    P = n => OPEN[n[0]] + n[1],
    ok =
      down.length === up.length &&
      down.every((n, i) => P(n) === P(up[up.length - 1 - i])) &&
      down[0][0] === top[0] &&
      down[0][1] === top[1];
  if (!ok) return { up, down: [], ok: false, why: 'nojoin', same: false };
  const same = down.every((n, i) => n[0] === up[up.length - 1 - i][0] && n[1] === up[up.length - 1 - i][1]);
  return { up, down, ok, why: '', same };
}
// The down strategies that give a valid return for this run ('root', 'next'), the chosen one first. Pentatonic
// octave diagonals only have two; elsewhere the strategy changes nothing and only the current one is listed.
export function dualStrategies(st, m) {
  const has = st.rstyle === 'oct' && m.s.idx.length === 5,
    cur = legSt(st, 'down').b3,
    list = has ? [cur, cur === 'next' ? 'root' : 'next'] : [cur];
  return list.filter(k => dualRun(st, m, k).ok);
}
// The return to suggest when Both is chosen for the first time: among the valid ones, the one that repeats the fewest
// inner positions of the ascent (different fingerings are the point), then the current one, then root before next.
export function suggestReturn(st, m) {
  const ok = dualStrategies(st, m);
  if (!ok.length) return null;
  const rep = k => {
    const r = dualRun(st, m, k),
      U = new Set(r.up.slice(1, -1).map(n => n[0] + '-' + n[1]));
    return r.down.slice(1, -1).filter(n => U.has(n[0] + '-' + n[1])).length;
  };
  return ok.reduce((b, k) => (rep(k) < rep(b) ? k : b), ok[0]);
}
// The run played and drawn: one leg, or in Both the ascent and then the descent, the turn sounding once. A Both
// setting with no valid return keeps the ascent alone (the page says why).
export function runPath(st, m) {
  if (st.rdir === 'both') {
    const r = dualRun(st, m);
    return r.ok ? r.up.concat(r.down.slice(1)) : r.up;
  }
  return runLeg(st, m, st.rdir === 'down' ? 'down' : 'up');
}
// CAGED shapes for Box view. Fret windows for tonic C (major, major pentatonic) and for tonic A (minor scales,
// named after the minor tonic): the same frets as the relative major, other names. Pattern numbers follow the shape.
export const CAGED_PAT = { E: 1, D: 2, C: 3, A: 4, G: 5 };
const CAGED_BASE = {
  maj: {
    t: 0,
    w: [
      ['C', 0, 3],
      ['A', 2, 5],
      ['G', 5, 8],
      ['E', 7, 10],
      ['D', 9, 13],
    ],
  },
  min: {
    t: 9,
    w: [
      ['A', 0, 3],
      ['G', 2, 5],
      ['E', 5, 8],
      ['D', 7, 10],
      ['C', 9, 13],
    ],
  },
};
// Every window of the tonic and scale that fits on frets 0..FMAX, lowest first: {shape, pat, lo, hi}.
export function cagedWindows(t, sc) {
  const B = CAGED_BASE[SC[sc].par === 'maj' ? 'maj' : 'min'],
    o = (t - B.t + 12) % 12,
    out = [];
  for (const [shape, lo, hi] of B.w)
    for (let k = -12; k <= FMAX; k += 12)
      // a window that starts behind the nut is kept, cut at fret 0, when it reaches fret 1: so open strings are boxed
      if (hi + o + k >= 1 && hi + o + k <= FMAX)
        out.push({ shape, pat: CAGED_PAT[shape], lo: Math.max(0, lo + o + k), hi: hi + o + k });
  // a cut window that lies inside another window adds nothing
  return out
    .filter(w => !out.some(x => x !== w && x.lo <= w.lo && x.hi >= w.hi && x.hi - x.lo > w.hi - w.lo))
    .sort((a, b) => a.lo - b.lo);
}
// The shape of the box overlay (Neck map and Diagonal run): st.cg is its index in cagedWindows(), clamped.
export const boxIdx = st => Math.max(0, Math.min(st.cg | 0, cagedWindows(st.t, st.sc).length - 1));
export const boxWin = st => cagedWindows(st.t, st.sc)[boxIdx(st)];
// The notes of a window, [string, fret], each string from low to high fret.
export function boxNotes(st, m, w) {
  const b = [];
  for (let s = 5; s >= 0; s--) for (let f = w.lo; f <= w.hi; f++) if (visible(st, m, s, f)) b.push([s, f]);
  return b;
}
// The box of a shape's window w: {notes: [string, fret] each string from low to high fret (as boxNotes), base: the
// same notes, bands: per string [lo, hi] of the outline (its lowest and highest note), phys: per string [lo, hi] that
// counts as inside the box (the window, widened to the outline), lo, hi: the fret range}.
export function boxSel(st, m, w = boxWin(st)) {
  const notes = [],
    bands = [],
    phys = [];
  for (let s = 5; s >= 0; s--) {
    const F = [];
    for (let f = w.lo; f <= w.hi; f++) if (visible(st, m, s, f)) F.push(f);
    F.forEach(f => notes.push([s, f]));
    if (F.length) {
      bands[s] = [F[0], F[F.length - 1]];
      phys[s] = [Math.min(w.lo, F[0]), Math.max(w.hi, F[F.length - 1])];
    } else phys[s] = [w.lo, w.hi];
  }
  return {
    notes,
    base: notes,
    bands,
    phys,
    lo: Math.min(...phys.map(b => b[0])),
    hi: Math.max(...phys.map(b => b[1])),
  };
}
// Whether string s, fret f is inside box b: a window {lo, hi}, a box from boxSel (its phys bands), or two boxes from
// dualSel (inside either); pad widens it.
export const inBoxAt = (b, s, f, pad = 0) =>
  b.parts
    ? b.parts.some(p => inBoxAt(p, s, f, pad))
    : b.phys
      ? f >= b.phys[s][0] - pad && f <= b.phys[s][1] + pad
      : f >= b.lo - pad && f <= b.hi + pad;
// ---------- Two boxes (Add box) ----------
// The second box is kept as its distance from the first in cagedWindows() (st.cgd: 0 = one box, -1 = the shape just
// below, 1 = the one just above...), so ◀ ▶ move both and keep their order, and a new tonic tries the same distance.
// The first box (st.cg) stays the anchor, even when the second is lower on the neck.
export const cgdOf = v => (Number.isInteger(v) ? v : 0);
// The second box's index for first box i among n shapes, or null (one box).
export function pairJ(n, i, d) {
  d = cgdOf(d);
  const j = i + d;
  return d && j >= 0 && j < n ? j : null;
}
// The distance to keep when the first box is now i of n (a new tonic, scale or first box): the same, else the
// neighbour on that side, else the neighbour on the other side, else 0 (one box).
export function pairFix(n, i, d) {
  d = cgdOf(d);
  if (!d) return 0;
  const sg = Math.sign(d);
  for (const x of [d, sg, -sg]) if (pairJ(n, i, x) != null) return x;
  return 0;
}
// The boxes shown in the current view: {i, j}, indexes in cagedWindows() (j null for one box); fell: two boxes are
// kept but they do not both fit this view (Diagonal run shows the shapes along the run only), so one box shows (the
// usual fit), and the saved pair is not touched.
export function boxPair(st, m) {
  const n = cagedWindows(st.t, st.sc).length,
    i = boxIdx(st),
    j = pairJ(n, i, st.cgd);
  if (st.view !== 'run') return { i, j, fell: false };
  if (j == null) return { i, j, fell: false };
  const ok = boxAllowed(st, m);
  if (ok.includes(i) && ok.includes(j)) return { i, j, fell: false };
  return { i: boxFit(st, m), j: null, fell: true };
}
// Two boxes: a and b from boxSel; only: the
// notes of one box only ([a only, b only]); shared: the notes in both (same string and fret); notes: every note once,
// each string from low to high fret (as boxSel); bands: per string, the lowest to highest note (for the legend's
// range); lo, hi: the fret range. Also usable as a box for inBoxAt and tonesInBox (inside either box).
export function dualSel(st, m, wa, wb) {
  const a = boxSel(st, m, wa),
    b = boxSel(st, m, wb),
    k = n => n[0] + '-' + n[1],
    A = new Set(a.notes.map(k)),
    B = new Set(b.notes.map(k)),
    notes = [];
  for (let s = 5; s >= 0; s--)
    for (let f = 0; f <= FMAX; f++) if (A.has(s + '-' + f) || B.has(s + '-' + f)) notes.push([s, f]);
  return {
    dual: true,
    a,
    b,
    parts: [a, b],
    notes,
    base: notes,
    shared: notes.filter(n => A.has(k(n)) && B.has(k(n))),
    only: [notes.filter(n => !B.has(k(n))), notes.filter(n => !A.has(k(n)))],
    lo: Math.min(a.lo, b.lo),
    hi: Math.max(a.hi, b.hi),
  };
}
// What the box shows in the current view: two boxes (dualSel) or one (boxSel).
export function boxShown(st, m) {
  const w = cagedWindows(st.t, st.sc),
    p = boxPair(st, m);
  return p.j != null ? dualSel(st, m, w[p.i], w[p.j]) : boxSel(st, m, w[p.i]);
}
// The shapes the box overlay may show: all of them, except in Diagonal run, where only the shapes whose fret window
// overlaps the run's fret range (lowest to highest fret of the run), even partly. Indexes in cagedWindows().
export function boxAllowed(st, m) {
  const w = cagedWindows(st.t, st.sc),
    all = w.map((_, i) => i);
  if (st.view !== 'run') return all;
  const r = runPath(st, m);
  if (!r.length) return all;
  const lo = Math.min(...r.map(n => n[1])),
    hi = Math.max(...r.map(n => n[1]));
  return all.filter(i => w[i].lo <= hi && w[i].hi >= lo);
}
// The shape to show: the current one if allowed, else the nearest allowed shape with the same letter, else the
// nearest allowed shape (by the fret its window starts on).
export function boxFit(st, m) {
  const w = cagedWindows(st.t, st.sc),
    i = boxIdx(st),
    ok = boxAllowed(st, m);
  if (!ok.length || ok.includes(i)) return i;
  const same = ok.filter(j => w[j].shape === w[i].shape),
    pool = same.length ? same : ok,
    d = j => Math.abs(w[j].lo - w[i].lo);
  return pool.reduce((b, j) => (d(j) < d(b) ? j : b), pool[0]);
}
export function visible(st, m, s, f) {
  return !!m.deg[(OPEN[s] + f) % 12];
}
export function seqFor(st, m) {
  let b = [];
  if (st.view === 'run') return runPath(st, m);
  else if (st.view === 'one') {
    for (let f = 0; f <= FMAX; f++) if (visible(st, m, st.str, f)) b.push([st.str, f]);
  } else if (st.view === 'map' && st.mbox) {
    const seen = new Set(),
      bx = boxShown(st, m);
    // two boxes: every position once, string by string from the low E, low to high fret on each (shared positions
    // once, some pitches twice). One box: low to high, one note per pitch.
    if (bx.dual) b = bx.notes.slice();
    else {
      b = bx.notes;
      b.sort((x, y) => OPEN[x[0]] + x[1] - (OPEN[y[0]] + y[1]));
      b = b.filter(n => {
        const k = OPEN[n[0]] + n[1];
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
    }
  }
  if (st.dir === 'down') return b.slice().reverse();
  if (st.dir === 'both') return b.concat(b.slice().reverse().slice(1));
  return b;
}
// Guide tones of a chord (from parseChord): its 3rd (3 or 4 semitones above the root) and its 7th (10 or 11, or 9 in
// a diminished seventh chord). [{pc, k}] with k '3' or '7'; a triad has only its 3rd, a sus or power chord none.
export function guideTones(c) {
  const own = c.pcs.slice(0, c.tones ?? c.pcs.length),
    iv = own.map(pc => (pc - c.root + 12) % 12),
    dim = iv.includes(3) && iv.includes(6),
    out = [];
  own.forEach((pc, i) => {
    if (iv[i] === 3 || iv[i] === 4) out.push({ pc, k: '3' });
    else if (iv[i] === 10 || iv[i] === 11 || (dim && iv[i] === 9)) out.push({ pc, k: '7' });
  });
  return out;
}
// ---------- Bend targets ----------
// Bends that land on a tone of chord c from string s, fret f: [{d, pitch, pc, name, fn}], d semitones up (1: a half
// step, 2: a whole step), pitch the MIDI note reached at the same fret, pc its pitch class, name its spelling in the
// chord (raw, shown with pretty), fn its place in the chord ('1', 'b3', '3', … '9'). Only the chord decides: not the
// key, the box or the frets that exist. A slash chord's bass outside the chord is no target.
export const BEND_STEPS = [1, 2];
export function bendsAt(s, f, c) {
  const own = c.pcs.slice(0, c.tones ?? c.pcs.length),
    ninth = (QM[c.q] || []).includes(14);
  return BEND_STEPS.map(d => ({ d, pitch: OPEN[s] + f + d }))
    .map(b => ({ ...b, pc: b.pitch % 12 }))
    .filter(b => own.includes(b.pc))
    .map(b => ({ ...b, name: c.raw[b.pc], fn: c.iv[b.pc] === '2' && ninth ? '9' : c.iv[b.pc] }));
}
// The strings bends are suggested on (indexes: high e, B, G). The pitch rule above does not depend on it.
export const BEND_STRINGS = [0, 1, 2];
// The cues to draw for chord c: [{s, f, to: bendsAt}], from the fretted scale notes of BEND_STRINGS that are inside
// box (from boxSel or dualSel; null: the whole neck) and among shown ([[string, fret], ...]; null: all of them).
export function bendTargets(st, m, c, box, shown) {
  const key = n => n[0] + '-' + n[1],
    only = [box && box.notes, shown].filter(Boolean).map(l => new Set(l.map(key))),
    out = [];
  for (const s of BEND_STRINGS)
    for (let f = 1; f <= FMAX; f++) {
      if (!visible(st, m, s, f) || only.some(o => !o.has(key([s, f])))) continue;
      const to = bendsAt(s, f, c);
      if (to.length) out.push({ s, f, to });
    }
  return out;
}
// Golden bend: the one bend to start during a chord (cur) that lands on the next one (next).
// The same harmony: same root, same tones (a bass note under it changes nothing).
const ownPcs = c => c.pcs.slice(0, c.tones ?? c.pcs.length);
export const sameHarmony = (a, b) => a.root === b.root && [...ownPcs(a)].sort().join() === [...ownPcs(b)].sort().join();
// How strong a landing note is: 0 the next chord's third or seventh, 1 its root or an altered fifth, 2 its fifth,
// 3 any other tone (suspended, sixth, ninth).
const goldTier = (b, next) =>
  guideTones(next).some(g => g.pc === b.pc) ? 0 : ['1', 'b5', '#5'].includes(b.fn) ? 1 : b.fn === '5' ? 2 : 3;
// Every candidate [{s, f, to, from, tier, fresh}] (to: one bend from bendsAt, from: the starting note in cur): from a
// fretted note of cur on BEND_STRINGS, inside the box or boxes. drawn: the chord's notes drawn on the neck; only: no
// other note shows (Chord tones only), else the scale's notes show too.
export function goldenBends(st, m, cur, next, box, drawn, only) {
  if (!cur || !next || sameHarmony(cur, next)) return [];
  const key = n => n[0] + '-' + n[1],
    D = new Set((drawn || []).map(key)),
    B = box && new Set(box.notes.map(key)),
    own = ownPcs(cur),
    out = [];
  for (const s of BEND_STRINGS)
    for (let f = 1; f <= FMAX; f++) {
      const pc = (OPEN[s] + f) % 12,
        k = key([s, f]),
        inScale = visible(st, m, s, f);
      if (!own.includes(pc) || !(D.has(k) || (!only && inScale))) continue;
      if (box && !(inScale ? B.has(k) : inBoxAt(box, s, f))) continue;
      for (const to of bendsAt(s, f, next))
        out.push({
          s,
          f,
          to,
          from: { name: cur.raw[pc], fn: bendsAt(s, f - 1, cur)[0].fn },
          tier: goldTier(to, next),
          fresh: !own.includes(to.pc),
        });
    }
  return out;
}
// The winner among them, on frets lo to hi (what the window shows of the neck), or null: the strongest landing note,
// then one the old chord does not have, then the half step, then the nearest to the middle of the playing area (the
// box or boxes, as far as they show), then by string and fret.
export function goldenPick(list, box, lo = 0, hi = FMAX) {
  const fr = box ? box.notes.map(n => n[1]) : [],
    mid = (Math.max(lo, fr.length ? Math.min(...fr) : lo) + Math.min(hi, fr.length ? Math.max(...fr) : hi)) / 2,
    rank = b => [b.tier, b.fresh ? 0 : 1, b.to.d, Math.abs(b.f - mid), b.s, b.f];
  return (
    list
      .filter(b => b.f >= lo && b.f <= hi)
      .map(b => [rank(b), b])
      .sort(([a], [b]) => {
        const i = a.findIndex((x, j) => x !== b[j]);
        return i < 0 ? 0 : a[i] - b[i];
      })
      .map(x => x[1])[0] || null
  );
}
// How many beats before the change the golden bend shows: two, or about 1.2 s at fast tempi, at most the whole chord.
export const goldenBeats = (beats, bpm) => Math.min(beats, Math.max(2, (1.2 * bpm) / 60));
// ---- Chord voicings (Progression) ----
// CAGED chord shapes as open chords, written from string 6 to string 1 ('x' = not played), with the pitch class of
// their root. A shape moves up the neck by the distance from that root. Major and minor chords have all five
// shapes; seventh chords only the usual E-form and A-form barre shapes. Suspended chords have the five too: root, 4th
// (or 2nd) and 5th, never the 3rd (the C and G forms leave out a string where the 3rd would sound or the hand run out).
const CAGED_CH = {
  maj: { E: '022100', A: 'x02220', C: 'x32010', G: '320003', D: 'xx0232' },
  min: { E: '022000', A: 'x02210', C: 'x3101x', G: '310033', D: 'xx0231' },
  sus4: { E: '022200', A: 'x02230', C: 'x3301x', G: '3x0013', D: 'xx0233' },
  sus2: { E: '024400', A: 'x02200', C: 'x3001x', G: '300033', D: 'xx0230' },
  7: { E: '020100', A: 'x02020' },
  maj7: { E: '0x110x', A: 'x02120' },
  m7: { E: '020000', A: 'x02010' },
  m7b5: { E: '0x00-1x', A: 'x0101x' },
  dim7: { E: '0x-10-1x', A: 'x0121x' },
};
const CAGED_ROOT = { E: 4, A: 9, C: 0, G: 7, D: 2 };
// '0x00-1x' -> frets for strings 6..1 (a '-' joins the next digit)
const shapeFrets = p => p.match(/-?\d|x/g).map(x => (x === 'x' ? null : +x));
// The shape family of a chord, from its own tones: maj, min, sus4, sus2, 7, maj7, m7, m7b5, dim7, or null (other chords).
export function chordKind(c) {
  const iv = new Set(c.pcs.slice(0, c.tones ?? c.pcs.length).map(pc => (pc - c.root + 12) % 12)),
    h = (...a) => a.every(x => iv.has(x)) && iv.size === a.length + 1;
  if (h(4, 7)) return 'maj';
  if (h(3, 7)) return 'min';
  if (h(5, 7)) return 'sus4';
  if (h(2, 7)) return 'sus2';
  if (h(4, 7, 10)) return '7';
  if (h(4, 7, 11)) return 'maj7';
  if (h(3, 7, 10)) return 'm7';
  if (h(3, 6, 10)) return 'm7b5';
  if (h(3, 6, 9)) return 'dim7';
  return null;
}
// The most frets between the lowest and the highest fretted note of a form. Only the E form of sus2 (024400) goes
// past it, once a barre replaces the open strings: it is playable as an open chord only.
const REACH = 3;
const reach = n => {
  const fr = n.map(x => x[1]).filter(f => f > 0);
  return Math.max(...fr) - Math.min(...fr);
};
// Every CAGED voicing of chord c on frets 0..FMAX: [{shape, n: [[string, fret], ...]}].
export function cagedVoicings(c) {
  const k = chordKind(c),
    out = [];
  if (!k) return out;
  for (const [shape, p] of Object.entries(CAGED_CH[k])) {
    const fr = shapeFrets(p).reverse(); // index 0 = string 1
    for (let o = (c.root - CAGED_ROOT[shape] + 12) % 12; o <= FMAX; o += 12) {
      const n = [];
      fr.forEach((f, s) => f != null && n.push([s, f + o]));
      if (n.every(([, f]) => f >= 0 && f <= FMAX) && reach(n) <= REACH) out.push({ shape, n });
    }
  }
  return out;
}
// Every close triad of chord c (its first three tones: root, 3rd or sus note, 5th) on three adjacent strings,
// strings set+1 to set+3 (set 0..3), each note once, within 4 frets.
export function triadVoicings(c, set) {
  const t = c.pcs.slice(0, c.tones ?? c.pcs.length).slice(0, 3),
    out = [];
  if (t.length < 3) return out;
  const on = s => {
    const a = [];
    for (let f = 0; f <= FMAX; f++) if (t.includes((OPEN[s] + f) % 12)) a.push(f);
    return a;
  };
  const [A, B, C] = [on(set), on(set + 1), on(set + 2)];
  for (const a of A)
    for (const b of B)
      for (const d of C) {
        const pcs = new Set([(OPEN[set] + a) % 12, (OPEN[set + 1] + b) % 12, (OPEN[set + 2] + d) % 12]);
        if (pcs.size === 3 && Math.max(a, b, d) - Math.min(a, b, d) <= 4)
          out.push({
            n: [
              [set, a],
              [set + 1, b],
              [set + 2, d],
            ],
          });
      }
  return out;
}
// Every tone of chord c on frets lo..hi.
export function tonesIn(c, lo, hi) {
  const n = [];
  for (let s = 0; s < 6; s++)
    for (let f = Math.max(0, lo); f <= Math.min(FMAX, hi); f++) if (c.pcs.includes((OPEN[s] + f) % 12)) n.push([s, f]);
  return n;
}
// Every tone of chord c inside box b (a window or a box from boxSel), pad frets wider on each side.
export const tonesInBox = (c, b, pad = 0) =>
  tonesIn(c, b.lo - pad, b.hi + pad).filter(([s, f]) => inBoxAt(b, s, f, pad));
// The voicing of every chord of a progression, in order: [[string, fret], ...] each, or null for "all chord tones".
// st.pvoice: all, caged, triad, flow (Smooth transitions: the one grip of smoothRoute); st.pset: triad string set; box:
// the box window {lo, hi}, a box from boxSel, or null.
// CAGED shapes and triads: every one, all along the neck; with the box on, every one that fits whole in the box (with
// two boxes, in one of them). A chord with none (no voicing of that kind: CAGED aug, 7sus4, 6th, 9th chords...; triad:
// power chords; or none that fits, see shapeGap) shows all its tones, inside the box when it is on.
export function progVoicings(events, st, box) {
  const route = st.pvoice === 'flow' ? smoothRoute(events, st, box) : null;
  return events.map(({ c }, i) => {
    if ((st.pvoice || 'all') === 'all') return null;
    const g = route ? route.grips[i] && [route.grips[i]] : chordVoicings(c, st, box);
    return g ? g.flatMap(x => x.n) : box ? tonesInBox(c, box) : tonesIn(c, 0, FMAX);
  });
}
// The voicings of chord c that progVoicings shows, each whole ({shape, n} for CAGED forms, {n} for triads), or null
// when it shows no voicing (All chord tones, a chord with no voicing of the kind, or none that fits the box). Smooth
// transitions: every grip the route can choose from.
export function chordVoicings(c, st, box) {
  const v = st.pvoice || 'all';
  if (v === 'all') return null;
  const parts = box ? box.parts || [box] : null,
    fit = shapesOf(c, st).filter(x => !parts || parts.some(p => x.n.every(([s, f]) => inBoxAt(p, s, f))));
  return fit.length ? fit : null;
}
const shapesOf = (c, st) =>
  st.pvoice === 'caged' ? cagedVoicings(c) : st.pvoice === 'flow' ? smoothGrips(c) : triadVoicings(c, st.pset | 0);
// Why chord c shows its tones instead of the CAGED forms or triads asked for: '' (it shows them, or No shape is
// chosen), 'none' (it has no shape of the kind), 'fit' (none fits whole in the box or boxes), or 'empty' (no shape
// there, and no chord tone either).
export function shapeGap(c, st, box) {
  if ((st.pvoice || 'all') === 'all' || chordVoicings(c, st, box)) return '';
  if (box && !tonesInBox(c, box).length) return 'empty';
  return shapesOf(c, st).length ? 'fit' : 'none';
}
// How the guide tones move from one chord to the next: from each guide tone of c at a position of cur to the
// guide tone of the next chord n, at a position of nxt, nearest in pitch (one or two semitones away, nearest on the
// neck first): [[s, f, s2, f2], ...]. near: only on the same string or an adjacent one (used when every chord tone
// is shown, so the lines stay short).
// A guide tone that is also a guide tone of the next chord stays and gets no line.
export function guideMoves(c, n, cur, nxt, near) {
  const g = guideTones(c).map(x => x.pc),
    gn = guideTones(n).map(x => x.pc),
    pitch = ([s, f]) => OPEN[s] + f,
    out = [];
  const to = nxt.filter(p => gn.includes(pitch(p) % 12));
  for (const p of cur) {
    const pc = pitch(p) % 12;
    if (!g.includes(pc) || gn.includes(pc)) continue;
    let best = null,
      bd = 1e9;
    for (const q of to) {
      const dp = Math.abs(pitch(q) - pitch(p));
      if (dp < 1 || dp > 2 || (near && Math.abs(q[0] - p[0]) > 1)) continue;
      const d = dp * 100 + Math.abs(q[0] - p[0]) * 10 + Math.abs(q[1] - p[1]);
      if (d < bd) [best, bd] = [q, d];
    }
    if (best) out.push([p[0], p[1], best[0], best[1]]);
  }
  return out;
}
// Arpeggio of chord c (from parseChord) for the Progression backing: n notes (MIDI), one per eighth note.
// The chord tones from the root upward (root in the bass octave, E2 to D♯3), then the octave, then back down, and
// again: R 3 5 8 5 3 R 3 … for a triad, R 3 5 7 8 7 5 3 … for a seventh chord. A slash chord's bass starts each pass,
// below the root.
export function arpNotes(c, n) {
  let r = 36 + c.root;
  if (r < 40) r += 12;
  const up = c.pcs
    .slice(0, c.tones ?? c.pcs.length)
    .map(pc => r + ((pc - c.root + 12) % 12))
    .sort((a, b) => a - b);
  up.push(r + 12);
  if (c.bass != null && c.bass !== c.root) up.unshift(r - ((c.root - c.bass + 12) % 12));
  const cyc = up.concat(up.slice(1, -1).reverse());
  return Array.from({ length: n }, (_, i) => cyc[i % cyc.length]);
}
// Progression playback starts on chip i (the selected one): the beat where it starts, 0 when there is no such chip.
export const progFrom = (events, i) => (events && events[i] ? events[i].start : 0);
// Beat b of a playback that started on beat `from` (b counts from Play, 0 after the count-in): its beat in the
// chart, wrapping to the first chord, or -1 when it has ended (no loop, past the last chord).
export function progBeat(b, from, total, loop) {
  const x = from + b;
  if (!loop && x >= total) return -1;
  return x % total;
}
// ---------- The progression's timeline ----------
// One reading of where a progression is, shared by the chip strip, the Practice strip and the playback cursor (and,
// later, the phone layout and Focus). Built from chipEvents() (or parseChart()); nothing here keeps time: the
// scheduler (prog-play.js) gives a position in beats and these helpers say what it means. Positions count beats from
// the start of the chart; bars and beats shown to the user count from 1.
const fl = x => Math.floor(x + 1e-9); // fractional beats (three chords in a 4/4 bar) floor as the user counts them
// The timeline of progression p (from chipEvents or parseChart) in bars of bpb beats, or null when p has no
// events. Each event is one occurrence (a chord repeated later is a new event): k its index, id the chip's index
// (e.i, the same as k for chips), the chord c, its symbol, numeral (chips only) and notes, start, beats and end in
// beats, and the bar and beat it starts on.
export function timeline(p, bpb) {
  if (!p || p.err || !p.events || !p.events.length) return null;
  const events = p.events.map((e, k) => ({
    k,
    id: e.i ?? k,
    c: e.c,
    sym: e.c.sym,
    rn: e.c.rn ?? '',
    notes: e.c.notes,
    start: e.start,
    beats: e.beats,
    end: e.start + e.beats,
    bar: fl(e.start / bpb) + 1,
    beat: fl(e.start - fl(e.start / bpb) * bpb) + 1,
  }));
  return { events, total: p.total, bpb, bars: Math.max(1, Math.ceil(p.total / bpb - 1e-9)) };
}
// Where position pos (in beats, 0 = the first beat) falls: the event k sounding there, its bar and beat (from 1),
// the meter, the number of bars, the progress through the chart and through the event (0 to 1), and whether the
// event was held over from an earlier bar. null before the start (count-in) or past the end.
export function tlAt(tl, pos) {
  if (!tl || pos < 0 || pos >= tl.total) return null;
  const ev = tl.events.find(e => pos >= e.start && pos < e.end);
  if (!ev) return null;
  const bar = fl(pos / tl.bpb) + 1;
  return {
    k: ev.k,
    ev,
    bar,
    beat: fl(pos - (bar - 1) * tl.bpb) + 1,
    bpb: tl.bpb,
    bars: tl.bars,
    progress: pos / tl.total,
    inEvent: (pos - ev.start) / ev.beats,
    held: bar > ev.bar,
  };
}
// The occurrence after (or before) event k as playback reaches it: the next one in the chart, or with loop the
// first (the last) one again; null at the end of the chart (the start) without loop. A chord that goes on over a
// bar line is still the same event: only a new event is a new attack.
export function tlNext(tl, k, loop) {
  if (!tl || !tl.events[k]) return null;
  return tl.events[k + 1] || (loop ? tl.events[0] : null);
}
export function tlPrev(tl, k, loop) {
  if (!tl || !tl.events[k]) return null;
  return tl.events[k - 1] || (loop ? tl.events[tl.events.length - 1] : null);
}
// The chart bar by bar: for each bar (n from 1), its range in beats (the last bar may be short) and its segments,
// one per event that sounds in it: the event (k, id), where the segment starts in the bar (at, in beats from the
// bar line), how long it is, how far into its event it starts (offset), and whether it is held over (the event
// started in an earlier bar: no new attack).
export function tlBars(tl) {
  if (!tl) return [];
  const out = [];
  for (let b = 0; b < tl.bars; b++) {
    const b0 = b * tl.bpb,
      b1 = Math.min(b0 + tl.bpb, tl.total),
      segs = [];
    tl.events.forEach(e => {
      const s = Math.max(e.start, b0),
        x = Math.min(e.end, b1);
      if (x - s > 1e-9)
        segs.push({ k: e.k, id: e.id, at: s - b0, beats: x - s, offset: s - e.start, held: e.start < b0 });
    });
    out.push({ n: b + 1, start: b0, end: b1, beats: b1 - b0, segs });
  }
  return out;
}
// Selecting (seeking) at position pos: the event that holds it and where that event really starts. Playback
// starts on an event's first beat (progFrom), never inside it, so a position inside an event selects the event.
export function tlSeek(tl, pos) {
  if (!tl) return null;
  const p = Math.max(0, Math.min(pos, tl.total - 1e-9)),
    a = tlAt(tl, p);
  return a ? { k: a.k, start: a.ev.start, bar: a.ev.bar, beat: a.ev.beat } : null;
}
// Sharing a progression by link: the link's hash is `#p=` and a code, a versioned JSON array in base64url:
// [version, tonic, scale, beats per bar, tempo, [[degree, shift, quality, beats], ...], name].
export const SHARE_V = 1;
const b64 = s => {
  let bin = '';
  for (const x of new TextEncoder().encode(s)) bin += String.fromCharCode(x);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const unb64 = s => {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(bin, ch => ch.charCodeAt(0)));
};
// p: {name, chips, bpb, bpm, t, sc} (what a saved preset holds). sc is a scale of the chart's key: its parent (maj,
// min or hmin) reads the chips, and the scale itself is offered for practice when the chart is opened.
export function shareCode(p) {
  return b64(JSON.stringify([SHARE_V, p.t, p.sc, p.bpb, p.bpm, p.chips.map(c => [c.d, c.a, c.q, c.b]), p.name || '']));
}
// The progression in a share code: {p: {name, chips, bpb, bpm, t, sc}}, or {err}: 'e_share' (not a progression
// this version can read), 'e_share_new' (made by a newer version). Every value is checked.
export function shareRead(code) {
  let a;
  try {
    a = JSON.parse(unb64(String(code)));
  } catch (e) {
    return { err: 'e_share' };
  }
  if (!Array.isArray(a) || !Number.isInteger(a[0]) || a[0] < 1) return { err: 'e_share' };
  if (a[0] > SHARE_V) return { err: 'e_share_new' };
  const [, t, sc, bpb, bpm, ch, name] = a,
    int = (x, lo, hi) => Number.isInteger(x) && x >= lo && x <= hi;
  const ok =
    int(t, 0, 11) &&
    typeof sc === 'string' &&
    Object.hasOwn(SC, sc) &&
    [2, 3, 4, 6].includes(bpb) &&
    int(bpm, 40, 220) &&
    Array.isArray(ch) &&
    ch.length >= 1 &&
    ch.length <= 256 &&
    ch.every(
      c =>
        Array.isArray(c) &&
        int(c[0], 0, 6) &&
        int(c[1], -1, 1) &&
        typeof c[2] === 'string' &&
        (c[2] === 'tri' || c[2] === '7th' || Object.hasOwn(QM, c[2])) &&
        typeof c[3] === 'number' &&
        c[3] > 0 &&
        c[3] <= 64,
    ) &&
    (name == null || typeof name === 'string');
  if (!ok) return { err: 'e_share' };
  return {
    p: {
      name: String(name || '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 80),
      chips: ch.map(([d, a, q, b]) => ({ d, a, q, b })),
      bpb,
      bpm,
      t,
      sc,
    },
  };
}
// ---------- Smooth transitions (Progression, st.pvoice 'flow') ----------
// One playable grip per chord, chosen over the whole chart so that the hand moves little from chord to chord.
// A grip: {n: [[string, fret], ...], tab: '', pos, span, fingers, caged, rooted}: tab as guitarists write it, string 6 to
// string 1 ('x2323x', a fret from 10 in parentheses), pos the lowest fretted fret (where the hand is: open strings do not
// count), reg its register (the average of its pitches, MIDI), mid the middle of its strings (their average).
export function gripTab(n) {
  const at = [];
  n.forEach(([s, f]) => (at[5 - s] = f > 9 ? `(${f})` : String(f)));
  return Array.from({ length: 6 }, (_, i) => at[i] ?? 'x').join('');
}
function gripOf(n, c, caged) {
  const fr = n.map(x => x[1]).filter(f => f > 0),
    pos = fr.length ? Math.min(...fr) : 1,
    low = n.reduce((a, b) => (a[0] > b[0] ? a : b)),
    atPos = fr.filter(f => f === pos).length,
    // the first finger can lie across the strings at the lowest fret, unless an open string sounds among them
    under = n.filter(x => x[1] === pos).map(x => x[0]),
    barre = !n.some(([s, f]) => f === 0 && s > Math.min(...under) && s < Math.max(...under));
  return {
    n,
    tab: gripTab(n),
    pos,
    reg: n.reduce((a, [s, f]) => a + OPEN[s] + f, 0) / n.length,
    mid: n.reduce((a, x) => a + x[0], 0) / n.length,
    span: fr.length ? Math.max(...fr) - pos : 0,
    fingers: fr.length - (barre && atPos > 1 ? atPos - 1 : 0),
    caged,
    rooted: (OPEN[low[0]] + low[1]) % 12 === c.root,
  };
}
// Every grip of chord c the route can use, lowest first: its CAGED forms, and compact ones on neighbouring strings, all
// their inversions: for a chord of four tones the "drop 2" voicings (the close chord with its second highest note an
// octave lower) on strings 1-4, 2-5 and 3-6, also with the open string beside them when that is the root (x05555); for
// one of three tones the close triads. Each tone of the chord is in every grip. None for chords of two or five tones.
const gripsOf = new Map(); // by root and tones: the same few chords come back at every drawing
export function smoothGrips(c) {
  const t = [...new Set(ownPcs(c))],
    id = [c.root, ...t].join();
  if (gripsOf.has(id)) return gripsOf.get(id);
  const seen = new Map(),
    add = (n, caged) => {
      const g = gripOf(n, c, caged);
      if (g.span <= REACH && g.fingers <= 4 && !seen.has(g.tab)) seen.set(g.tab, g);
    };
  // (the A form of a diminished seventh has no seventh: left out here)
  const whole = n => new Set(n.map(([s, f]) => (OPEN[s] + f) % 12)).size === t.length;
  cagedVoicings(c).forEach(x => whole(x.n) && add(x.n, true));
  if (t.length === 3) for (let set = 0; set < 4; set++) triadVoicings(c, set).forEach(x => add(x.n, false));
  if (t.length === 4) {
    const up = t.map(pc => (pc - c.root + 12) % 12).sort((a, b) => a - b);
    for (let set = 0; set < 3; set++)
      for (let i = 0; i < 4; i++) {
        // the close chord from its tone i up, then its second highest note down an octave: low to high
        const close = [0, 1, 2, 3].map(k => up[(i + k) % 4] + (i + k > 3 ? 12 : 0)),
          v = [close[2] - 12, close[0], close[1], close[3]];
        for (let o = 24; o <= 96; o += 12) {
          const n = v.map((p, k) => [set + 3 - k, c.root + o + p - OPEN[set + 3 - k]]),
            fr = n.map(x => x[1]);
          if (Math.min(...fr) < 0 || Math.max(...fr) > FMAX) continue;
          // an open string goes with frets near the nut only
          if (Math.min(...fr) === 0 && Math.max(...fr) > REACH + 1) continue;
          add(n, false);
          if (set < 2 && OPEN[set + 4] % 12 === c.root && n[0][1] > 0) add([...n, [set + 4, 0]], false);
        }
      }
  }
  const all = [...seen.values()].sort((a, b) => a.pos - b.pos || a.span - b.span || (a.tab < b.tab ? -1 : 1));
  gripsOf.set(id, all);
  return all;
}
// How hard it is to go from grip a to grip b: nothing for a note that stays on its string and fret, more for one that
// moves, for a string that starts or stops sounding, for a shift of the hand (large ones most), for the whole chord
// sounding higher or lower (beyond two semitones) and for a move across the neck to other strings.
const W = { reg: 0.5, mid: 3, pos: 1, far: 0.5 };
export function gripMove(a, b) {
  const A = new Map(a.n),
    B = new Map(b.n);
  let k = 0;
  for (let s = 0; s < 6; s++) {
    const x = A.get(s),
      y = B.get(s);
    if (x === y) continue;
    if (x == null || y == null) k += 1.5;
    else k += 1 + 0.5 * (x && y ? Math.abs(x - y) : 1);
  }
  const d = Math.abs(a.pos - b.pos);
  return (
    k +
    d +
    2 * Math.max(0, d - 2) +
    W.reg * Math.max(0, Math.abs(a.reg - b.reg) - 2) ** 2 +
    W.mid * (a.mid - b.mid) ** 2
  );
}
// How far grip g is from the grip chosen to start on, home: a soft pull towards its place on the neck and its register,
// free within three frets and five semitones.
export const gripAway = (g, home) =>
  W.pos * Math.max(0, Math.abs(g.pos - home.pos) - 3) + W.far * Math.max(0, Math.abs(g.reg - home.reg) - 5);
// How hard a grip is by itself: a stretch, four fingers; the root elsewhere than in the bass counts a little too.
export const gripHard = g => 0.5 * Math.max(0, g.span - 1) + (g.fingers > 3 ? 0.5 : 0) + (g.rooted ? 0 : 0.5);
const inBox = (g, box) => !box || (box.parts || [box]).some(p => g.n.every(([s, f]) => inBoxAt(p, s, f)));
// The route through events: {grips: one grip per event (null: the chord has none, or none whole in the box), first: the
// first event with a grip (-1: none), starts: the grips it can start on}. st.pstart: the tab of the starting grip; when the
// first chord has no such grip (another chart, key or box), the lowest CAGED form, else the lowest grip. st.ploop: the
// change from the last chord back to the first counts too. A chord repeated keeps its grip, and a chord without
// one is skipped. The least total effort wins; the lowest grip when two routes are equal.
let routed = { key: '' };
export function smoothRoute(events, st, box) {
  const key = JSON.stringify([
    events.map(e => [e.c.root, ownPcs(e.c)]),
    st.pstart || '',
    !!st.ploop,
    box && (box.parts || [box]).map(p => p.phys || [p.lo, p.hi]),
  ]);
  if (routed.key === key) return routed.route;
  const grips = events.map(() => null),
    // the changes of chord: {c, G: its grips, at: the events that hold it}
    runs = [];
  events.forEach((e, i) => {
    const G = smoothGrips(e.c).filter(g => inBox(g, box)),
      was = runs[runs.length - 1];
    if (!G.length) return;
    if (was && sameHarmony(was.c, e.c)) was.at.push(i);
    else runs.push({ c: e.c, G, at: [i] });
  });
  const route = { grips, first: runs.length ? runs[0].at[0] : -1, starts: runs.length ? runs[0].G : [] };
  if (runs.length) {
    const S = route.starts,
      mine = S.find(g => g.tab === st.pstart),
      start = mine || S.find(g => g.caged) || S[0],
      last = runs.length - 1;
    runs[0].G = [start];
    // looped, a last chord that is the first one again is held over the turn
    if (st.ploop && last > 0 && sameHarmony(runs[last].c, runs[0].c)) runs[last].G = [start];
    let cost = [0];
    for (let r = 1; r <= last; r++) {
      const from = [],
        now = runs[r].G.map((g, j) => {
          let best = Infinity;
          runs[r - 1].G.forEach((p, i) => {
            const x = cost[i] + gripMove(p, g);
            if (x < best - 1e-9) [best, from[j]] = [x, i];
          });
          return (
            best + gripHard(g) + (mine ? gripAway(g, mine) : 0) + (r === last && st.ploop ? gripMove(g, start) : 0)
          );
        });
      runs[r].from = from;
      cost = now;
    }
    let j = cost.reduce((b, x, i) => (x < cost[b] - 1e-9 ? i : b), 0);
    for (let r = last; r >= 0; r--) {
      runs[r].at.forEach(i => (grips[i] = runs[r].G[j]));
      if (r) j = runs[r].from[j];
    }
  }
  routed = { key, route };
  return route;
}
// The starting grip a tap on string s, fret f chooses among starts: one that has this note as its lowest, else one that
// has it at all; the easiest of them. null: none has it.
export function startAt(starts, s, f) {
  const rank = g => (g.n.some(x => x[0] > s) ? 10 : 0) + gripHard(g);
  return starts
    .filter(g => g.n.some(x => x[0] === s && x[1] === f))
    .reduce((a, b) => (a && rank(a) <= rank(b) ? a : b), null);
}
