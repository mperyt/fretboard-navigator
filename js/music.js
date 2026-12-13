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
// Every scale the app offers, in the order of the Scale buttons. A new scale also needs
// sc_, scl_ and scs_ names in both text tables (js/strings.js); the tests check this.
export const SC = {
  maj: { name: 'major', par: 'maj', idx: [0, 1, 2, 3, 4, 5, 6], core: [0, 1, 2, 4, 5] },
  min: { name: 'natural minor', par: 'min', idx: [0, 1, 2, 3, 4, 5, 6], core: [0, 2, 3, 4, 6] },
  hmin: { name: 'harmonic minor', par: 'hmin', idx: [0, 1, 2, 3, 4, 5, 6], core: [0, 2, 3, 4] },
  Mpent: { name: 'major pentatonic', par: 'maj', idx: [0, 1, 2, 4, 5], core: [0, 1, 2, 4, 5] },
  mpent: { name: 'minor pentatonic', par: 'min', idx: [0, 2, 3, 4, 6], core: [0, 2, 3, 4, 6] },
};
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
export function model(st) {
  const s = SC[st.sc],
    par = PAR[s.par],
    names = spell(st.t, st.sc),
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
      nm = {};
    ks.forEach((k, j) => (nm[pcs[j]] = pretty(names[k])));
    chords.push({ rn, name: pretty(names[i]) + q, pcs, nm, notes: ks.map(k => pretty(names[k])) });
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
export function parseChord(tok) {
  const r = /^([A-G])([#b♯♭]?)([^/]*)(?:\/([A-G])([#b♯♭]?))?$/.exec(tok);
  if (!r) return null;
  const ivs = QM[r[3]];
  if (!ivs) return null;
  const li = LET.indexOf(r[1]),
    root = (LPC[li] + accOf(r[2]) + 12) % 12,
    pcs = [],
    nm = {},
    notes = [];
  ivs.forEach(iv => {
    const pc = (root + iv) % 12,
      L = (li + OFF[iv % 12]) % 7,
      a = ((pc - LPC[L] + 18) % 12) - 6,
      n = pretty(LET[L] + (a > 0 ? '#'.repeat(a) : 'b'.repeat(-a)));
    if (!pcs.includes(pc)) {
      pcs.push(pc);
      nm[pc] = n;
      notes.push(n);
    }
  });
  let bass = null,
    tones = pcs.length;
  if (r[4]) {
    bass = (LPC[LET.indexOf(r[4])] + accOf(r[5]) + 12) % 12;
    if (!pcs.includes(bass)) {
      pcs.push(bass);
      nm[bass] = pretty(r[4] + (r[5] || ''));
      notes.push(nm[bass]);
    }
  }
  return {
    sym: pretty(r[1] + (r[2] || '')) + r[3] + (r[4] ? '/' + pretty(r[4] + (r[5] || '')) : ''),
    root,
    pcs,
    nm,
    notes,
    bass,
    tones,
  };
}
export function parseChart(text, bpb) {
  const bars = String(text || '')
    .split('|')
    .map(x => x.trim())
    .filter(x => x.length);
  if (!bars.length) return { err: 'e_empty' };
  const events = [];
  let beat = 0;
  for (let bi = 0; bi < bars.length; bi++) {
    const toks = bars[bi].split(/\s+/),
      len = bpb / toks.length;
    for (const tk of toks) {
      if (tk === '.' || tk === '-' || tk === '%') {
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
export function runPath(st, m) {
  const opts = startOpts(st),
    s0 = opts[Math.min(st.start, opts.length - 1)];
  if (!s0) return [];
  if (st.rdir === 'down') return st.rstyle === 'free' ? runFreeDn(st, m, s0) : runOctDn(st, m, s0);
  return st.rstyle === 'free' ? runFree(st, m, s0) : runOct(st, m, s0);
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
    const seen = new Set();
    b = boxNotes(st, m, boxWin(st));
    b.sort((x, y) => OPEN[x[0]] + x[1] - (OPEN[y[0]] + y[1]));
    b = b.filter(n => {
      const k = OPEN[n[0]] + n[1];
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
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
// ---- Chord voicings (Progression) ----
// CAGED chord shapes as open chords, written from string 6 to string 1 ('x' = not played), with the pitch class of
// their root. A shape moves up the neck by the distance from that root. Major and minor chords have all five
// shapes; seventh chords only the usual E-form and A-form barre shapes.
const CAGED_CH = {
  maj: { E: '022100', A: 'x02220', C: 'x32010', G: '320003', D: 'xx0232' },
  min: { E: '022000', A: 'x02210', C: 'x3101x', G: '310033', D: 'xx0231' },
  7: { E: '020100', A: 'x02020' },
  maj7: { E: '0x110x', A: 'x02120' },
  m7: { E: '020000', A: 'x02010' },
  m7b5: { E: '0x00-1x', A: 'x0101x' },
  dim7: { E: '0x-10-1x', A: 'x0121x' },
};
const CAGED_ROOT = { E: 4, A: 9, C: 0, G: 7, D: 2 };
// '0x00-1x' -> frets for strings 6..1 (a '-' joins the next digit)
const shapeFrets = p => p.match(/-?\d|x/g).map(x => (x === 'x' ? null : +x));
// The shape family of a chord, from its own tones: maj, min, 7, maj7, m7, m7b5, dim7, or null (other chords).
export function chordKind(c) {
  const iv = new Set(c.pcs.slice(0, c.tones ?? c.pcs.length).map(pc => (pc - c.root + 12) % 12)),
    h = (...a) => a.every(x => iv.has(x)) && iv.size === a.length + 1;
  if (h(4, 7)) return 'maj';
  if (h(3, 7)) return 'min';
  if (h(4, 7, 10)) return '7';
  if (h(4, 7, 11)) return 'maj7';
  if (h(3, 7, 10)) return 'm7';
  if (h(3, 6, 10)) return 'm7b5';
  if (h(3, 6, 9)) return 'dim7';
  return null;
}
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
      if (n.every(([, f]) => f >= 0 && f <= FMAX)) out.push({ shape, n });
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
const meanFret = n => n.reduce((a, x) => a + x[1], 0) / n.length;
// The position of an arpeggio when the box is off: five frets from one fret below the root on string 6.
export const arpPos = c => Math.max(0, ((c.root - (OPEN[5] % 12) + 12) % 12) - 1);
// The voicing of every chord of a progression, in order: [[string, fret], ...] each, or null for "all chord tones".
// st.pvoice: all, caged, triad, arp; st.pset: triad string set; box: the box window {lo, hi} or null.
// Triads: every triad on the string set (with the box on, every one inside it; if none fits, as below).
// With the box on, each chord takes the voicing with the fewest notes outside the box (then the one nearest its
// middle). With the box off, the first chord takes its voicing nearest the nut, each next one the voicing nearest
// the one before. An arpeggio keeps the position of the first chord (or the box). A chord with no voicing of that
// kind (CAGED: sus, aug, 6th, 9th chords...; triad: power chords) shows its tones in the same position.
export function progVoicings(events, st, box) {
  const v = st.pvoice || 'all';
  if (v === 'all' || !events.length) return events.map(() => null);
  let prev = null;
  const p0 = box ? box.lo : arpPos(events[0].c),
    lo = box ? box.lo : p0,
    hi = box ? box.hi : p0 + 4;
  return events.map(({ c }) => {
    const cand = v === 'caged' ? cagedVoicings(c) : v === 'triad' ? triadVoicings(c, st.pset | 0) : [];
    let pick;
    const outN = n => (box ? n.filter(([, f]) => f < box.lo || f > box.hi).length : 0);
    if (!cand.length) pick = tonesIn(c, lo, hi);
    else if (v === 'triad' && (!box || cand.some(x => !outN(x.n))))
      // triads: every one on the string set, all along the neck (inside the box when it is on)
      pick = cand.filter(x => !outN(x.n)).flatMap(x => x.n);
    else if (box) {
      const out = n => n.filter(([, f]) => f < box.lo || f > box.hi).length,
        mid = (box.lo + box.hi) / 2;
      pick = cand.reduce((b, x) => {
        const d = out(x.n) - out(b.n) || Math.abs(meanFret(x.n) - mid) - Math.abs(meanFret(b.n) - mid);
        return d < 0 ? x : b;
      }).n;
    } else {
      const ref = prev ? meanFret(prev) : -1;
      pick = cand.reduce((b, x) => (Math.abs(meanFret(x.n) - ref) < Math.abs(meanFret(b.n) - ref) ? x : b)).n;
    }
    prev = pick;
    return pick;
  });
}
// How the guide tones move from one chord to the next: from each guide tone of c at a position of cur to the
// guide tone of the next chord n, at a position of nxt, nearest in pitch (one or two semitones away, nearest on the
// neck first): [[s, f, s2, f2], ...]. same: only on the same string (used when every chord tone is shown).
// A guide tone that is also a guide tone of the next chord stays and gets no line.
export function guideMoves(c, n, cur, nxt, same) {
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
      if (dp < 1 || dp > 2 || (same && q[0] !== p[0])) continue;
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
