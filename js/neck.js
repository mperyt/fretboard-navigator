// Neckster: the neck drawing (SVG) and its legend, and clicks on the neck.
import {
  OPEN,
  FMAX,
  SNAME,
  pretty,
  prettyIv,
  ivLabel,
  model,
  startOpts,
  runPath,
  dualRun,
  cagedWindows,
  boxSel,
  boxPair,
  dualSel,
  tonesInBox,
  guideTones,
  guideMoves,
  progVoicings,
  tonesIn,
  chordVoicings,
  shapeGap,
  bendTargets,
  goldenBends,
  goldenPick,
  sameHarmony,
  boxShown,
  smoothRoute,
  startAt,
} from './music.js';
import { pluck } from './audio.js';
import { $, esc } from './ui-kit.js';
import { rt } from './state.js';
import { L, strLab } from './i18n.js';
import { boxOn } from './box.js';
import { bendsOn, bendMode, bendPick } from './bends.js';
import { set, draw } from './app.js';
import { look } from './view-prog.js';
import { GEO, noteX, boxL, boxR } from './pan.js';
export const COL = { root: ['#e5484d', '#ffffff'], core: ['#f5b83d', '#3a2600'], add: ['#4f8ff7', '#ffffff'] };
export const LUP = '#ff6b4a',
  LDN = '#5ec8ff',
  GUIDE = '#d58cff'; // guide tones (3rd and 7th) in Progression
// Draws the neck for the state passed in, which hides the app state of the same name.
// One colour per CAGED shape, for the box outlines and fills: C blue, A green, G amber, E orange, D violet.
export const SHAPECOL = { C: '#4fb3ff', A: '#4cc38a', G: '#f5b83d', E: '#ff7a45', D: '#b48cff' };
// Smooth transitions: the route through the chart in the state passed in (smoothRoute), or null in another mode.
export function flowRoute(st) {
  if (st.view !== 'prog' || st.pvoice !== 'flow' || !rt.PROG) return null;
  return smoothRoute(rt.PROG.events, st, boxOn(st) ? boxShown(st, model(st)) : null);
}
// Progression with CAGED forms, Triads or Smooth transitions, for the state passed in and its box BX (or null): what the drawing, the legend
// and the line above it share (rt.shapes, js/state.js).
function chordShapes(st, m, BX) {
  const E = (rt.PROG && rt.PROG.events) || [];
  if (st.view !== 'prog' || (st.pvoice || 'all') === 'all' || !E.length) return null;
  // in the count-in, the chord Play starts on (its notes show, dashed) says why it has no shape
  const c = curChord(st, m) || (rt.P && E[rt.P.first] ? E[rt.P.first].c : null);
  const route = flowRoute(st),
    i = !rt.P ? Math.min(rt.progSel, E.length - 1) : rt.P.idx < 0 ? rt.P.first : rt.P.idx,
    // the chord named as the next one: none in the count-in, without Next chord, or after the last chord without loop
    next = !st.pnext || E.length < 2 || (rt.P && rt.P.idx < 0) ? -1 : i + 1 < E.length ? i + 1 : st.ploop ? 0 : -1;
  return {
    gap: c ? shapeGap(c, st, BX) : '',
    c,
    flow: route && { route, i, next, pick: !rt.P && i === route.first },
    gaps: E.map(e => [shapeGap(e.c, st, BX), e.c]).filter(([g]) => g),
  };
}
// The chord whose tones are ringed as the current chord, in the state passed in: in Progression the chord playing
// (or, stopped, the selected chip; none during the count-in), elsewhere the chord chosen under the neck, or null.
export function curChord(st, m) {
  if (st.view !== 'prog') return st.chord >= 0 ? m.chords[st.chord] || null : null;
  const E = rt.PROG && rt.PROG.events.length ? rt.PROG.events : null,
    i = E ? (rt.P ? rt.P.idx : Math.min(rt.progSel, E.length - 1)) : -1;
  return i >= 0 ? E[i].c : null;
}
// What the neck's labels are measured from: {ch: the current chord, num: intervals shown (Intervals or Both),
// ref: the chord whose root is 1 (Chord root preferred and a current chord), or null for the scale tonic,
// fb: Chord root preferred but no current chord (the tonic stands in, until a chord is chosen or plays)}.
export function labRef(st, m) {
  const ch = curChord(st, m),
    num = st.lab === 'd' || st.lab === 'b',
    want = st.ref === 'chord';
  return { ch, num, ref: num && want && ch ? ch : null, fb: num && want && !ch };
}
// The reference as a short text: "Scale · A", "Chord · F♯m", "Scale · A (no chord)".
export function refText(st, m, R = labRef(st, m)) {
  return R.ref
    ? L('ref_chord_s', { c: R.ref.sym || R.ref.name })
    : L('ref_scale_s', { n: pretty(m.names[0]) }) + (R.fb ? ' ' + L('ref_nochord') : '');
}
// One note's dot at x, y: its colour c ([fill, text]) and its label: LB 'n' the name, 'd' the interval, 'b' both
// (the name above the interval, in a slightly larger dot). Also drawn in the header's Show on fretboard menu.
export function dotMark(x, y, LB, name, iv, c) {
  const fs = t => (t.length >= 4 ? 10 : t.length === 3 ? 11.5 : 13),
    txt = (ty, size, t, cls) =>
      `<text${cls ? ` class="${cls}"` : ''} x="${x}" y="${ty}" font-size="${size}" font-weight="600" text-anchor="middle" fill="${c[1]}" style="pointer-events:none">${t}</text>`;
  let h = `<circle cx="${x}" cy="${y}" r="${LB === 'b' ? 14.5 : 13}" fill="${c[0]}"/>`;
  if (LB === 'b')
    h += txt(y - 1.5, name.length >= 4 ? 9.5 : 11, name, 'nm') + txt(y + 10, iv.length >= 3 ? 10 : 11, iv, 'iv');
  else {
    const lab = LB === 'd' ? iv : name;
    h += txt(y + 4.5, fs(lab), lab);
  }
  return h;
}
// A bend cue (Bend targets): a dark badge with a curved arrow going up and ½ (cyan, a half step) or 1 (orange, a whole
// step); with both, one badge of two rows, ½ over 1. x: its left edge, cy: its middle; ds: the distances in semitones,
// [1], [2] or [1, 2]. 22 wide: it fits between a note and the ring of the note one fret higher.
export const BEND = { 1: ['½', '#40d8e8'], 2: ['1', '#ff9852'] };
export function bendMark(x, cy, ds) {
  const rh = ds.length > 1 ? 14 : 16, // two rows stay inside the string spacing
    top = cy - (rh * ds.length) / 2;
  return (
    `<rect x="${x}" y="${top}" width="22" height="${rh * ds.length}" rx="4" fill="#120b08" stroke="${ds.length > 1 ? '#efe6d2' : BEND[ds[0]][1]}" stroke-width="1.3"/>` +
    ds
      .map((d, i) => {
        const [n, col] = BEND[d],
          c = top + rh * (i + 0.5);
        return `<path d="M${x + 3} ${c + 4.5}Q${x + 8} ${c + 4.5} ${x + 8} ${c - 1.5}" fill="none" stroke="${col}" stroke-width="1.7" stroke-linecap="round"/><path d="M${x + 5} ${c - 1}L${x + 8} ${c - 5.2}L${x + 11} ${c - 1}Z" fill="${col}"/><text x="${x + 16.5}" y="${c + 4.5}" font-size="13" font-weight="700" text-anchor="middle" fill="${col}">${n}</text>`;
      })
      .join('')
  );
}
// The Golden bend's badge: filled gold with a dark arrow and number, its right edge a point (towards the next chord),
// so its shape tells it apart too. 25 wide.
export const GOLD = '#ffdf4d';
export function goldMark(x, cy, d) {
  const ink = '#1d1204',
    a = x + 2.5;
  return `<path d="M${x + 3} ${cy - 9.5}H${x + 19}L${x + 25.5} ${cy}L${x + 19} ${cy + 9.5}H${x + 3}Q${x} ${cy + 9.5} ${x} ${cy + 6.5}V${cy - 6.5}Q${x} ${cy - 9.5} ${x + 3} ${cy - 9.5}Z" fill="${GOLD}" stroke="${ink}" stroke-width="1.6" stroke-linejoin="round"/><path d="M${a} ${cy + 5}Q${a + 4.5} ${cy + 5} ${a + 4.5} ${cy - 1.5}" fill="none" stroke="${ink}" stroke-width="2" stroke-linecap="round"/><path d="M${a + 1.2} ${cy - 1}L${a + 4.5} ${cy - 5.8}L${a + 7.8} ${cy - 1}Z" fill="${ink}"/><text x="${x + 16}" y="${cy + 4.8}" font-size="13.5" font-weight="800" text-anchor="middle" fill="${ink}">${BEND[d][0]}</text>`;
}
// A string that is not played: a white × on a dark disc, so it reads on the nut, on the neck and on the page.
export const muteMark = (x, y) =>
  `<circle cx="${x}" cy="${y}" r="8.5" fill="#120b08"/><path d="M${x - 4} ${y - 4}L${x + 4} ${y + 4}M${x + 4} ${y - 4}L${x - 4} ${y + 4}" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round"/>`;
// They sit at the nut; once the nut is scrolled out of the window (a phone), at the window's left edge.
function pinMutes() {
  const g = $('mutes');
  if (!g) return;
  const n = $('neck').getBoundingClientRect(),
    w = $('neck').closest('.neckwrap').getBoundingClientRect(),
    left = n.width ? ((w.left - n.left) * GEO.W) / n.width : 0;
  g.setAttribute('transform', `translate(${Math.max(0, left + 11 - (GEO.NUT - 2))} 0)`);
}
// The frets whose note and badge show in the window: the neck scrolls sideways on narrow screens.
function viewFrets() {
  const n = $('neck').getBoundingClientRect(),
    w = $('neck').closest('.neckwrap').getBoundingClientRect(),
    k = GEO.W / n.width;
  if (!n.width) return [0, FMAX];
  return [
    Math.max(0, Math.ceil(((w.left - n.left) * k + 17 - GEO.NUT) / GEO.FW + 0.5)),
    Math.min(FMAX, Math.floor(((w.right - n.left) * k - 38 - GEO.NUT) / GEO.FW + 0.5)),
  ];
}
// The Golden bend among the candidates G (rt.bends.gold): the one shown stays while it is in view and nothing else
// changed.
function goldNow(G) {
  const [lo, hi] = viewFrets(),
    id = b => [b.s, b.f, b.to.d].join('-'),
    was = rt.gold && rt.gold.key === G.key && G.list.find(b => id(b) === rt.gold.k && b.f >= lo && b.f <= hi),
    pick = was || goldenPick(G.list, G.box, lo, hi);
  rt.gold = pick && { key: G.key, k: id(pick) };
  return pick;
}
// After a pan or a new window size: another Golden bend if the one shown left the window. Never moves the neck.
let panned = 0;
const repick = () => {
  clearTimeout(panned);
  panned = setTimeout(() => {
    const G = rt.bends && rt.bends.gold;
    if (G && G.list.length && goldNow(G) !== G.pick) draw();
  }, 150);
};
document.querySelector('.neckwrap').addEventListener('scroll', repick, { passive: true });
addEventListener('resize', repick);
document.querySelector('.neckwrap').addEventListener('scroll', pinMutes, { passive: true });
addEventListener('resize', pinMutes);
// The colour of pitch class pc on the neck (scale role; a chord tone outside the scale is grey); measured from a
// chord's root (ref), the tonic is an ordinary scale note.
export function dotCol(m, pc, ref) {
  const d = m.deg[pc];
  return d ? COL[ref && d.role === 'root' ? 'core' : d.role] : ['#8f8880', '#ffffff'];
}
export function drawNeck(st) {
  const m = model(st),
    { NUT, FW, Y0, SP } = GEO; // one transform for the notes, lines, rings, boxes, ears and scrolling (js/pan.js)
  const fx = noteX,
    sy = s => Y0 + s * SP;
  let h = `<rect x="${NUT}" y="${Y0 - 16}" width="${FMAX * FW}" height="${5 * SP + 32}" rx="3" fill="#241510"/>`;
  // The box overlay: in Neck map it dims the notes outside the shape; in Diagonal run it only adds the outline.
  // BW is the shape's window, BX from boxSel. Two boxes (Add box): BW2 is the second shape's window, BX from dualSel;
  // SH: the positions in both (same string and fret).
  const BP = boxOn(st) ? boxPair(st, m) : null,
    WINS = cagedWindows(st.t, st.sc),
    BW = BP ? WINS[BP.i] : null,
    BW2 = BP && BP.j != null ? WINS[BP.j] : null,
    BX = BW2 ? dualSel(st, m, BW, BW2) : BW ? boxSel(st, m, BW) : null,
    inBox = new Set(BX ? BX.notes.map(([s, f]) => s + '-' + f) : []),
    SH = BW2 ? new Set(BX.shared.map(([s, f]) => s + '-' + f)) : null;
  // One outline around a shape's notes: on each string a band from its lowest to its highest note, half a fret
  // wider on each side (from in front of the nut when it holds an open string), as tall as the string spacing.
  // B0: the band [lo, hi] per string; a string with no note between two that have one takes the band of the string
  // above it, so the outline stays in one piece.
  const bandPts = B0 => {
    const B = B0.map(b => b && b.slice());
    const hasB = B.map((b, s) => s).filter(s => B[s]);
    if (hasB.length) for (let s = hasB[0] + 1; s < hasB[hasB.length - 1]; s++) if (!B[s]) B[s] = B[s - 1].slice();
    const xl = s => boxL(B[s][0]),
      xr = s => boxR(B[s][1]),
      top = s => sy(s) - SP / 2,
      ss = [0, 1, 2, 3, 4, 5].filter(s => B[s]),
      pts = [];
    ss.forEach(s => pts.push([xr(s), top(s)], [xr(s), top(s) + SP]));
    ss.slice()
      .reverse()
      .forEach(s => pts.push([xl(s), top(s) + SP], [xl(s), top(s)]));
    return pts;
  };
  const ptsStr = pts => pts.map(p => p.join(',')).join(' ');
  let boxLine = '';
  if (BW2) {
    // Two boxes: each shape's own outline in its colour, lightly filled, so the positions they share show both fills.
    // Their numbered ears (above the neck, js/box.js) tell them apart without colour.
    const op = st.view === 'run' && st.rdir === 'both' ? 0.22 : 0.28;
    [
      [BX.a, BW, 1],
      [BX.b, BW2, 2],
    ].forEach(([b, w, n]) => {
      const pts = ptsStr(bandPts(b.bands)),
        col = SHAPECOL[w.shape];
      if (!pts) return;
      h += `<polygon id="${n === 1 ? 'boxshape' : 'boxshape2'}" class="boxpair" data-role="${n}" data-shape="${w.shape}" points="${pts}" fill="${col}" fill-opacity="${op}" stroke="${col}" stroke-width="2" stroke-linejoin="miter"/>`;
      // the outline again over the fret wires, as its sides lie on them (else only the top and bottom show)
      boxLine += `<polygon class="boxline" data-role="${n}" points="${pts}" fill="none" stroke="${col}" stroke-width="3" stroke-linejoin="miter" style="pointer-events:none"/>`;
    });
  } else if (BW) {
    // The box: one solid outline around the shape.
    const pts = ptsStr(bandPts(BX.bands)),
      col = SHAPECOL[BW.shape],
      op = st.view === 'run' && st.rdir === 'both' ? '.22' : '.28';
    if (pts) {
      h += `<polygon id="boxshape" points="${pts}" fill="${col}" fill-opacity="${op}" stroke="${col}" stroke-width="2" stroke-linejoin="miter"/>`;
      // the outline again over the fret wires, as its sides lie on them (else only the top and bottom show)
      boxLine = `<polygon class="boxline" points="${pts}" fill="none" stroke="${col}" stroke-width="3" stroke-linejoin="miter" style="pointer-events:none"/>`;
    }
  }
  rt.shapes = chordShapes(st, m, BX);
  [3, 5, 7, 9, 15, 17, 19, 21].forEach(
    f => (h += `<circle cx="${fx(f)}" cy="${Y0 + 2.5 * SP}" r="6" fill="#e9e2d4" fill-opacity=".8"/>`),
  );
  h += `<circle cx="${fx(12)}" cy="${Y0 + 1.5 * SP}" r="6" fill="#e9e2d4" fill-opacity=".8"/><circle cx="${fx(12)}" cy="${Y0 + 3.5 * SP}" r="6" fill="#e9e2d4" fill-opacity=".8"/>`;
  for (let f = 1; f <= FMAX; f++)
    h += `<line x1="${NUT + f * FW}" x2="${NUT + f * FW}" y1="${Y0 - 16}" y2="${Y0 + 5 * SP + 16}" stroke="#bdb8ae" stroke-width="3"/>`;
  h += `<rect x="${NUT - 6}" y="${Y0 - 16}" width="8" height="${5 * SP + 32}" fill="#efe6d2"/>`;
  SNAME.forEach(
    (n, s) =>
      (h += `<line x1="${NUT - 40}" x2="${NUT + FMAX * FW}" y1="${sy(s)}" y2="${sy(s)}" stroke="#d8d0c2" stroke-width="${1 + s * 0.35}"/><text x="4" y="${sy(s) + 5}" font-size="14" fill="var(--mute)">${strLab(s)}</text>`),
  );
  for (let f = 0; f <= FMAX; f++)
    h += `<text x="${fx(f)}" y="${Y0 + 5 * SP + 40}" font-size="13" text-anchor="middle" fill="var(--mute)" font-weight="${[3, 5, 7, 9, 12, 15, 17, 19, 21].includes(f) ? 600 : 400}">${f}</text>`;
  h += boxLine;
  const RP = st.view === 'run' ? runPath(st, m) : [],
    onP = new Set(RP.map(n => n[0] + '-' + n[1]));
  // Pick mode (Diagonal run): the roots that can start a run are bright and ringed; the rest is dimmed.
  const PK = rt.picking && st.view === 'run' ? new Map(startOpts(st).map((o, i) => [o[0] + '-' + o[1], i])) : null;
  const DUAL = st.view === 'run' && st.rdir === 'both' ? dualRun(st, m) : null;
  if (DUAL && DUAL.ok) h += (PK ? '<g opacity=".3">' : '') + dualLines(DUAL, fx, sy) + (PK ? '</g>' : '');
  else if (RP.length) {
    if (PK) h += '<g opacity=".3">';
    for (let i = 1; i < RP.length; i++) {
      const a = RP[i - 1],
        b = RP[i];
      const slide = !!b[2];
      h += `<line x1="${fx(a[1])}" y1="${sy(a[0])}" x2="${fx(b[1])}" y2="${sy(b[0])}" stroke="${st.rdir === 'down' ? LDN : LUP}" stroke-width="3" stroke-linecap="round"${slide ? ' stroke-dasharray="5 5"' : ''}/>`;
    }
    if (PK) h += '</g>';
  }
  const pv = st.view === 'prog',
    key = n => n[0] + '-' + n[1];
  let ch = st.chord >= 0 ? m.chords[st.chord] : null,
    nx = null,
    CP = null,
    NP = null,
    GT = null,
    after = null; // the chord after the current one (in the count-in, after the first), shown or not
  if (pv) {
    ch = null;
    if (rt.PROG && rt.PROG.events.length) {
      const E = rt.PROG.events,
        i = rt.P ? rt.P.idx : Math.min(rt.progSel, E.length - 1),
        // during the count-in: the chord Play starts on; after the last chord: the first with loop, else none
        ni = rt.P && i < 0 ? rt.P.first : i + 1 < E.length ? i + 1 : st.ploop ? 0 : -1;
      if (i >= 0) ch = E[i].c;
      const a = i < 0 ? ni : i,
        an = i < 0 ? (a + 1 < E.length ? a + 1 : st.ploop ? 0 : -1) : ni;
      after = { c: E[a].c, next: an >= 0 && an !== a ? E[an].c : null, end: an < 0, id: a + '>' + an };
      // the next chord: during the count-in, then during the whole chord (st.pnext) or on its last beat only
      if (ni >= 0 && ((rt.P && rt.P.idx < 0) || (i >= 0 && E.length > 1 && (st.pnext || (rt.P && rt.P.last)))))
        nx = E[ni].c;
      // where each chord is played: its voicing, or every chord tone (inside the box when it is on)
      const V = progVoicings(E, st, BX),
        at = (c, v) => v || (BX ? tonesInBox(c, BX) : tonesIn(c, 0, FMAX)),
        cp = ch ? at(ch, V[i]) : [],
        np = nx ? at(nx, V[ni]) : [];
      CP = new Set(cp.map(key));
      NP = new Set(np.map(key));
      if (st.pguide && ch) {
        GT = new Set(guideTones(ch).map(x => x.pc));
        // how the guide tones move to the next chord: a line from each to where it goes, whether or not the next
        // chord is shown. With every chord tone shown, to the same or an adjacent string; with the box on, the
        // target may be one fret outside the box.
        if (E.length > 1 && i >= 0 && ni >= 0) {
          const gn = E[ni].c,
            to = V[ni] || (BX ? tonesInBox(gn, BX, 1) : tonesIn(gn, 0, FMAX));
          guideMoves(ch, gn, cp, to, !chordVoicings(ch, st, BX)).forEach(
            ([s1, f1, s2, f2]) =>
              (h += `<line class="gmove" x1="${fx(f1)}" y1="${sy(s1)}" x2="${fx(f2)}" y2="${sy(s2)}" stroke="${GUIDE}" stroke-width="4" stroke-linecap="round"/>`),
          );
        }
      }
    }
  }
  // the labels: note names, intervals or both; intervals from the scale tonic or the current chord's root (R.ref)
  const R = labRef(st, m),
    LB = st.lab === 'd' || st.lab === 'b' ? st.lab : 'n',
    keyName = pretty(m.names[0]) + ' ' + L('scl_' + st.sc);
  // Smooth transitions: STAY the notes of the grip that stay for the next chord; START the other notes of the first
  // chord, a tap on one chooses the grip the route starts on (startAt).
  const FL = rt.shapes && rt.shapes.flow,
    STAY = new Set(FL && nx ? [...CP].filter(k => NP.has(k)) : []),
    START = new Map();
  if (FL && FL.pick)
    for (const g of FL.route.starts)
      for (const [s, f] of g.n)
        if (!CP.has(s + '-' + f) && !START.has(s + '-' + f)) START.set(s + '-' + f, startAt(FL.route.starts, s, f).tab);
  const ring = (s, f, w, dash, col = '#ffffff') =>
    `<circle cx="${fx(f)}" cy="${sy(s)}" r="17.5" fill="none" stroke="${col}" stroke-width="${w}"${dash ? ' stroke-dasharray="4 3"' : ''}/>`;
  for (let s = 0; s < 6; s++)
    for (let f = 0; f <= FMAX; f++) {
      const pc = (OPEN[s] + f) % 12,
        d = m.deg[pc],
        k = s + '-' + f,
        inP = onP.has(k);
      const inC = pv ? !!(CP && CP.has(k)) : !!(ch && ch.pcs.includes(pc)),
        inN = pv ? !!(NP && NP.has(k) && !inC) : false;
      if (inN) h += ring(s, f, 2, true, f === 0 ? 'var(--ink)' : '#ffffff');
      const alt = START.get(k);
      if (pv && st.ptones && ch && !inC && !alt) continue; // chord tones only
      if (!d && !inC && !alt) continue; // a chord tone outside the scale: a grey dot
      let op = 1;
      if (st.view === 'run' && !inP) op = 0.22;
      // Both directions: only the notes of the two runs (the rest of the scale would hide the routes)
      if (DUAL && !inP && !PK) continue;
      if (st.view === 'one' && s !== st.str) op = 0.22;
      if (BW && st.view === 'map' && !inBox.has(k)) op = 0.22;
      if (pv && ch && !inC) op = 0.4;
      if (BW && pv && !inC && !inBox.has(k)) op = 0.22;
      if (alt) op = 0.7;
      const pk = PK ? PK.get(k) : undefined;
      if (PK) op = pk != null ? 1 : 0.22;
      // measured from a chord's root, the scale tonic is an ordinary scale note (the chord's root has the thick ring)
      const c = dotCol(m, pc, R.ref);
      const name = d ? pretty(d.name) : ch.nm[pc] || '',
        iv = LB === 'n' ? '' : prettyIv(ivLabel(pc, m, R.ref, ch));
      h += `<g data-s="${s}" data-f="${f}"${pk != null ? ` data-pick="${pk}"` : ''}${alt ? ` data-start="${alt}"` : ''} style="cursor:${PK && pk == null ? 'default' : 'pointer'}" opacity="${op}">`;
      // with intervals shown: the detail on hover ("G♯ · 7 in A major · 3 of E")
      if (LB !== 'n')
        h += `<title>${esc(
          name +
            ' · ' +
            L('iv_in', { i: prettyIv(ivLabel(pc, m, null, ch)), k: keyName }) +
            (ch ? ' · ' + L('iv_of', { i: prettyIv(ivLabel(pc, m, ch, ch)), c: ch.sym || ch.name }) : ''),
        )}</title>`;
      // a position both boxes share: a small bar on each side of the note, in each shape's colour (the lower box on
      // the left), edged in white, so the pair reads even without colour
      if (SH && SH.has(k)) {
        const [cl, cr] = (BW2.lo < BW.lo ? [BW2, BW] : [BW, BW2]).map(w => SHAPECOL[w.shape]),
          bh = bendsOn(st) ? 25 : 14; // taller with Bend targets, to show above and below a cue
        h += `<g class="shmark" style="pointer-events:none"><rect x="${fx(f) - 23.5}" y="${sy(s) - bh / 2}" width="3" height="${bh}" rx="1" fill="${cl}" stroke="#ffffff" stroke-width=".8"/><rect x="${fx(f) + 20.5}" y="${sy(s) - bh / 2}" width="3" height="${bh}" rx="1" fill="${cr}" stroke="#ffffff" stroke-width=".8"/></g>`;
      }
      if (pk != null)
        h += `<circle class="pickring" cx="${fx(f)}" cy="${sy(s)}" r="17.5" fill="none" stroke="#ffffff" stroke-width="2.5" pointer-events="all"/>`;
      if (inC) {
        const g = !!(GT && GT.has(pc));
        // in front of the nut the ring is on the page, not on the neck: drawn in the ink colour
        // under the neck (Chords in the key), a chord tone outside the scale gets a dashed ring
        h += ring(
          s,
          f,
          g ? 4 : (pv || R.ref) && pc === ch.root ? 4.5 : 2.5,
          !pv && !d,
          g ? GUIDE : f === 0 ? 'var(--ink)' : '#ffffff',
        );
      }
      if (STAY.has(k))
        h += `<circle class="stay" cx="${fx(f)}" cy="${sy(s)}" r="21.5" fill="none" stroke="${f === 0 ? 'var(--ink)' : '#ffffff'}" stroke-width="2" stroke-dasharray="4 3"/>`;
      h += dotMark(fx(f), sy(s), LB, name, iv, c) + '</g>';
    }
  if (rt.cur)
    h += `<circle cx="${fx(rt.cur[1])}" cy="${sy(rt.cur[0])}" r="18" fill="none" stroke="#ffffff" stroke-width="3"/>`;
  // Bend targets: a cue at each note to bend from, for the current chord (never the next one). During the count-in,
  // the chord Play starts on, fainter. With Chord tones only, just the notes shown are bent. rt.bends: what the
  // explanation under the neck reads (js/bends.js).
  rt.bends = null;
  if (bendsOn(st)) {
    const mode = bendMode(st),
      pre = pv && !!rt.P && rt.P.idx < 0,
      bc = pre ? nx : ch,
      own = pv ? [...((pre ? NP : CP) || [])].map(k => k.split('-').map(Number)) : null,
      only = pv && st.ptones ? own : null;
    let list = bc && mode !== 'gold' ? bendTargets(st, m, bc, BX, only) : [],
      gold = null;
    const filter = !!(bc && only && mode !== 'gold' && !list.length && bendTargets(st, m, bc, BX, null).length);
    // Golden bend: one bend from the current chord into the next. Stopped, at once; playing, when its time has come
    // (rt.P.gold, from the playback's own clock). It takes the place of the cue on its note; the others go softer and
    // those on notes of the next chord only go.
    if (mode !== 'cur' && after) {
      const L0 = after.next ? goldenBends(st, m, after.c, after.next, BX, own, !!only) : [];
      gold = {
        ...after,
        same: !after.end && (!after.next || sameHarmony(after.c, after.next)),
        list: L0,
        box: BX,
        key: [after.id, after.c.sym, after.next && after.next.sym, ...L0.map(b => [b.s, b.f, b.to.d].join('-'))].join(
          ' ',
        ),
        due: !pre && (!rt.P || rt.P.gold),
        pick: null,
      };
      if (gold.due) gold.pick = goldNow(gold);
    }
    const G = gold && gold.pick;
    if (G)
      list = list.filter(({ s, f }) => {
        const k = s + '-' + f;
        return !(s === G.s && f === G.f) && !(NP && NP.has(k) && !CP.has(k));
      });
    rt.bends = { c: bc, list, filter, gold };
    // right of the note, centred on its string
    h += `<g id="bends" style="pointer-events:none"${pre ? ' opacity=".65"' : ''}><g class="bendcur"${G ? ' opacity=".55"' : ''}>${list
      .map(({ s, f, to }) => {
        const ds = to.map(b => b.d);
        return `<g class="bend" data-k="${s}-${f}" data-d="${ds.join(' ')}">${bendMark(fx(f) + 12.5, sy(s), ds)}</g>`;
      })
      .join(
        '',
      )}</g>${G ? `<g class="bend gold" data-k="${G.s}-${G.f}" data-d="${G.to.d}">${goldMark(fx(G.f) + 12.5, sy(G.s), G.to.d)}</g>` : ''}</g>`;
  }
  // Smooth transitions: a × at the nut on each string the grip leaves out, as chord diagrams have it (in the count-in, of
  // the grip Play starts on). None for a chord that shows its tones.
  const grip = FL && FL.route.grips[FL.i];
  if (grip)
    h += `<g id="mutes" style="pointer-events:none">${[0, 1, 2, 3, 4, 5]
      .filter(s => !grip.n.some(n => n[0] === s))
      .map(s => `<g class="mute" data-s="${s}">${muteMark(NUT - 2, sy(s))}</g>`)
      .join('')}</g>`;
  $('neck').innerHTML = h;
  pinMutes();
}
// Both directions: the lines of the way up (warm) and of the way down (cold). Each move between two notes is one
// piece (a move along a string is cut at every note of either run on that string, for drawing only). A piece only one
// run uses is drawn on its centre line, over a dark casing so a crossing with no shared note shows a gap, not a
// junction. A piece both runs use gets two thin lanes, up on one side and down on the other: the side comes from one
// normal per piece (from its lower-fret end), so it does not flip with the direction; along a string, up is above.
// Dashes always mean a slide, each lane keeps its own. Arrows point the way each run goes, on long pieces, at a fork
// (where the runs part at a shared note) and after the turn. While one run plays, the other is dimmed
// (rt.leg). If the two runs are the same notes both ways with the same slides: one neutral line, arrows both ways.
export function dualLines(D, fx, sy) {
  const R = 13,
    OFF = 0.3 * R,
    k2 = n => n[0] + '-' + n[1],
    shared = new Set(D.up.map(k2).filter(k => D.down.some(n => k2(n) === k))),
    onStr = {};
  D.up.concat(D.down).forEach(([s, f]) => (onStr[s] = onStr[s] || new Set()).add(f));
  const pieces = (L, leg) => {
    const out = [];
    for (let i = 1; i < L.length; i++) {
      const a = L[i - 1],
        b = L[i],
        sl = !!b[2],
        first = i === 1,
        fork = shared.has(k2(a));
      if (a[0] === b[0]) {
        const lo = Math.min(a[1], b[1]),
          hi = Math.max(a[1], b[1]),
          cut = [...onStr[a[0]]].filter(f => f > lo && f < hi).sort((x, y) => x - y),
          fs = [lo, ...cut, hi];
        if (b[1] < a[1]) fs.reverse();
        for (let j = 1; j < fs.length; j++)
          out.push({ leg, a: [a[0], fs[j - 1]], b: [a[0], fs[j]], sl, first: first && j === 1, fork: fork && j === 1 });
      } else out.push({ leg, a, b, sl, first, fork });
    }
    return out;
  };
  const key = p => {
      const [x, y] = [p.a, p.b].sort((u, v) => u[1] - v[1] || u[0] - v[0]);
      return k2(x) + '_' + k2(y);
    },
    U = pieces(D.up, 'up'),
    W = pieces(D.down, 'down'),
    UK = new Map(U.map(p => [key(p), p])),
    WK = new Map(W.map(p => [key(p), p])),
    neutral = U.length === W.length && U.every(p => WK.has(key(p)) && WK.get(key(p)).sl === p.sl);
  const leg = rt.playing && rt.leg && !neutral ? rt.leg : null,
    col = p => (neutral ? '#efe6d2' : p.leg === 'down' ? LDN : LUP),
    op = p => (leg && p.leg !== leg ? 0.35 : 1);
  let cas = '',
    lin = '',
    arr = '';
  const draw = (p, lane) => {
    const [x1, y1, x2, y2] = [fx(p.a[1]), sy(p.a[0]), fx(p.b[1]), sy(p.b[0])],
      len = Math.hypot(x2 - x1, y2 - y1),
      ux = (x2 - x1) / len,
      uy = (y2 - y1) / len;
    let ox = 0,
      oy = 0;
    if (lane) {
      // the normal of the piece from its lower-fret end: the same for both runs
      const [c, d] = [p.a, p.b].sort((u, v) => u[1] - v[1] || u[0] - v[0]),
        dx = fx(d[1]) - fx(c[1]),
        dy = sy(d[0]) - sy(c[0]),
        l = Math.hypot(dx, dy);
      const nx = -dy / l,
        ny = dx / l;
      const side = p.leg === 'up' ? -1 : 1;
      ox = nx * OFF * side;
      oy = ny * OFF * side;
    }
    const X1 = x1 + ox,
      Y1 = y1 + oy,
      X2 = x2 + ox,
      Y2 = y2 + oy,
      o = op(p),
      w = lane ? 2.5 : 3,
      dash = p.sl ? ' stroke-dasharray="5 5"' : '';
    if (!lane && len > 2 * R)
      cas += `<line x1="${X1 + ux * R}" y1="${Y1 + uy * R}" x2="${X2 - ux * R}" y2="${Y2 - uy * R}" stroke="#241510" stroke-width="8" opacity="${o}"/>`;
    lin += `<line class="rl ${p.leg}${lane ? ' lane' : ''}${p.sl ? ' slide' : ''}" data-a="${k2(p.a)}" data-b="${k2(p.b)}" x1="${X1}" y1="${Y1}" x2="${X2}" y2="${Y2}" stroke="${col(p)}" stroke-width="${w}" stroke-linecap="round"${dash} opacity="${o}"/>`;
    // an arrow where there is room: past both discs, on a long piece, at a fork or after the turn
    if (len - 2 * R >= 18 && (len >= 90 || p.fork || (p.first && p.leg === 'down'))) {
      const t = neutral ? (p.leg === 'up' ? 0.4 : 0.6) : 0.5,
        cx = X1 + (X2 - X1) * t,
        cy = Y1 + (Y2 - Y1) * t,
        a = (Math.atan2(uy, ux) * 180) / Math.PI;
      arr += `<path class="rarrow ${p.leg}" d="M4.5 0 L-3.5 -3.6 L-3.5 3.6 Z" fill="${col(p)}" opacity="${o}" transform="translate(${cx} ${cy}) rotate(${a})"/>`;
    }
  };
  // the way down is drawn over the way up, each over its own casing, so a crossing shows a gap
  let out = '';
  if (neutral) {
    U.forEach(p => draw(p, false));
    out = cas + lin;
    W.forEach(p => draw(p, false)); // the same lines: only their arrows are kept
  } else {
    U.forEach(p => draw(p, WK.has(key(p))));
    out = cas + lin;
    cas = lin = '';
    W.forEach(p => draw(p, UK.has(key(p))));
    out += cas + lin;
  }
  return `<g id="dualrun"${neutral ? ' data-same="1"' : ''}>${out}${arr}</g>`;
}
// The legend under the neck.
// Called by draw() right after drawNeck(), with the same state (while a box's ear is dragged, the boxes previewed), so it
// always names what is on the neck. The page is touched only when a text or a mark changes.
let legShown = '';
export function legend(st) {
  const m = model(st),
    seven = m.s.idx.length === 7,
    R = labRef(st, m);
  // measured from a chord's root, the scale tonic has no colour of its own (it is a scale note like the others)
  const leg = R.ref ? [] : [['root', L('root')]];
  leg.push(['core', seven ? L('core') : L('scalenotes')]);
  if (seven) leg.push(['add', L('added_leg')]);
  let lh = leg
    .map(([r, l]) => `<span><span class="dot" style="background:${COL[r][0]}"></span>${esc(l)}</span>`)
    .join('');
  // intervals shown: what they are measured from (kept up to date while a progression plays, see refLive)
  if (R.num)
    lh += `<span class="legref" id="legref">${esc(L('ref_leg', { r: refText(st, m, R) }))}</span>${R.ref ? `<span><span class="dot ring root"></span>${esc(L('rootring'))}</span>` : ''}`;
  // an arrow sample: a short line with its arrowhead, pointing right (up) or left (down)
  const arrow = (c, left) =>
    `<svg class="larr" width="34" height="10" viewBox="0 0 34 10" aria-hidden="true"><line x1="2" y1="5" x2="32" y2="5" stroke="${c}" stroke-width="3" stroke-linecap="round"/><path d="${left ? 'M10 5 L18 1.4 L18 8.6 Z' : 'M24 5 L16 1.4 L16 8.6 Z'}" fill="${c}"/></svg>`;
  if (st.view === 'run' && rt.picking)
    lh = `<span class="pickmsg" role="status">${esc(L(st.rdir === 'both' ? 'pickmsg_both' : 'pickmsg'))}</span>`;
  else if (st.view === 'run' && st.rdir === 'both') {
    const D = dualRun(st, m),
      msg = rt.runnote || (!D.ok ? L('dual_none') : D.same ? L('dual_same') : !st.bhint ? L('dual_hint') : '');
    lh += `<span>${arrow(LUP)}${esc(L('goingup'))}</span>`;
    if (D.ok)
      lh += `<span>${arrow(LDN, true)}${esc(L('goingdown'))}</span><span>${esc(L('dashed'))}</span><span><svg class="larr" width="34" height="10" viewBox="0 0 34 10" aria-hidden="true"><line x1="2" y1="2.5" x2="32" y2="2.5" stroke="${LUP}" stroke-width="2.5"/><line x1="2" y1="7.5" x2="32" y2="7.5" stroke="${LDN}" stroke-width="2.5"/></svg>${esc(L('dual_shared'))}</span>`;
    else lh += `<span>${esc(L('dashed'))}</span>`;
    if (msg) lh += `<span class="dualmsg" role="status">${esc(msg)}</span>`;
  } else if (st.view === 'run')
    lh += `<span><span class="lsw" style="background:${st.rdir === 'down' ? LDN : LUP}"></span>${esc(L(st.rdir === 'down' ? 'goingdown' : 'goingup'))}</span><span>${esc(L('dashed'))}</span>`;
  if (st.view === 'prog')
    lh += `<span><span class="dot ring"></span>${esc(L('curchord'))}</span>${st.pguide ? `<span><span class="dot ring guide"></span>${esc(L('guidetones'))}</span>` : ''}<span><span class="dot ring next"></span>${esc(L('nextchord'))}</span>${st.pvoice === 'flow' ? `<span><svg class="larr" style="vertical-align:-4px" width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">${muteMark(9, 9)}</svg>${esc(L('fl_mute'))}</span>` : ''}${st.pvoice === 'flow' && st.pnext ? `<span><span class="dot ring stay"></span>${esc(L('fl_stay'))}</span>` : ''}<span><span class="dot grey"></span>${esc(L('outscale'))}</span>`;
  else if (st.chord >= 0) {
    lh += `<span><span class="dot ring"></span>${esc(L('chordtone'))}</span>`;
    // a chord from the parent key over a pentatonic: its tones outside the scale
    if (m.chords[st.chord].pcs.some(pc => !m.deg[pc]))
      lh += `<span><span class="dot grey ring next"></span>${esc(L('outscale'))}</span>`;
  }
  // Bend targets: the two cues (their detail for one note is in the line above the legend)
  if (bendsOn(st)) {
    const mode = bendMode(st);
    if (mode !== 'gold')
      lh += [1, 2]
        .map(
          d =>
            `<span class="legbend"><svg class="larr" width="24" height="18" viewBox="-1 -1 24 18" aria-hidden="true">${bendMark(0, 8, [d])}</svg>${esc(L('bend_leg' + d))}</span>`,
        )
        .join('');
    if (mode !== 'cur')
      lh += `<span class="legbend leggold"><svg class="larr" width="28" height="21" viewBox="-1 -1 28 21" aria-hidden="true">${goldMark(0, 9.5, 1)}</svg>${esc(L('gold_leg'))}</span>`;
  }
  // with the box on: the key's box shown, in its colour, so it is told apart from a chord's form
  if (boxOn(st) && !(st.view === 'run' && rt.picking)) {
    const P = boxPair(st, m),
      W = cagedWindows(st.t, st.sc),
      sw = (k, n) =>
        `<span class="lbox" style="border-color:${SHAPECOL[k]};background:${SHAPECOL[k]}24">${n ? `<b class="ltab" style="background:${SHAPECOL[k]}">${n}</b>` : ''}</span>`;
    if (P.j != null) {
      // two boxes: each with its colour and number, then the positions they share (counted before any display filter)
      const n = dualSel(st, m, W[P.i], W[P.j]).shared.length,
        cl = SHAPECOL[(W[P.j].lo < W[P.i].lo ? W[P.j] : W[P.i]).shape],
        cr = SHAPECOL[(W[P.j].lo < W[P.i].lo ? W[P.i] : W[P.j]).shape];
      [P.i, P.j].forEach(
        (i, r) =>
          (lh += `<span class="legbox" data-role="${r + 1}">${sw(W[i].shape, r + 1)}${esc(L('bx_one', { s: L('cg_' + W[i].shape), a: W[i].lo, b: W[i].hi }))}</span>`),
      );
      lh += `<span class="legshared" data-tip="${esc(L('t_bx_shared'))}"><svg class="larr" width="34" height="16" viewBox="0 0 34 16" aria-hidden="true">${n ? `<rect x="5" y="1" width="3" height="14" rx="1" fill="${cl}" stroke="#ffffff" stroke-width=".8"/><circle cx="17" cy="8" r="6" fill="var(--mute)"/><rect x="26" y="1" width="3" height="14" rx="1" fill="${cr}" stroke="#ffffff" stroke-width=".8"/>` : `<circle cx="17" cy="8" r="6" fill="none" stroke="var(--mute)" stroke-width="1.5"/>`}</svg>${esc(n ? L('bx_shared', { n }) : L('bx_noshared'))}</span>`;
    } else {
      const k = W[P.i].shape;
      lh += `<span class="legbox">${sw(k)}${esc(L('cgshape', { s: L('cg_' + k) }))}</span>`;
      if (P.fell) lh += `<span class="dualmsg" role="status">${esc(L('bx_fell'))}</span>`;
    }
  }
  if (lh !== legShown) $('legend').innerHTML = legShown = lh;
  shapeLine();
}
// The line above the legend: why the chord shows its tones instead of a shape. It is there as soon as one chord of the
// chart needs it, as tall as its longest text (the unseen copies), so nothing moves when the chord changes. It is not
// announced: it changes with the music. With Smooth transitions it names the grip shown and the next one, as guitarists
// write them, from the route the rings are drawn from; the next one while Next chord is on and a chord follows.
let lineShown = '';
function shapeLine() {
  const S = rt.shapes,
    say = ([g, c]) => esc(L('shape_' + g, { c: c.sym || c.name })),
    F = S && S.flow,
    on = F && F.route.first >= 0,
    E = on ? rt.PROG.events : [],
    grip = i => `<b>${esc(E[i].c.sym)}</b> <span class="gtab">${F.route.grips[i].tab}</span>`,
    // the longest grip of the chart keeps the next one in its place
    wide = E.map((e, i) => (F.route.grips[i] ? i : -1))
      .filter(i => i >= 0)
      .reduce((a, i) => (a < 0 || len(E[i], F.route.grips[i]) > len(E[a], F.route.grips[a]) ? i : a), -1),
    row = (cls, lab, i, arrow) =>
      `<span class="grow ${cls}">${arrow ? '<span class="garr" aria-hidden="true">→</span> ' : ''}<span class="glab">${esc(L(lab))}</span> <span class="gcell"><span class="gh" aria-hidden="true">${grip(wide)}</span><span class="gtxt">${grip(i)}</span></span></span>`,
    line = (i, j) => row('gnow', 'fl_now', i) + (j >= 0 ? ' ' + row('gnext', 'fl_next', j, true) : ''),
    unseen = t => `<div class="gh" aria-hidden="true">${t}</div>`,
    all = S ? [...new Set(S.gaps.map(say))] : [],
    h = (on ? all.concat(line(wide, wide)) : all).map(unseen).join(''),
    now =
      S && S.gap
        ? say([S.gap, S.c])
        : on && F.route.grips[F.i]
          ? line(F.i, F.next >= 0 && F.route.grips[F.next] ? F.next : -1)
          : '',
    key = h + '|' + now;
  // how to change the first grip, while it can be done; its room stays, so nothing moves
  $('griphint').hidden = !on;
  $('griphint').innerHTML = `<span${F && F.pick ? '' : ' class="gh"'}>${esc(L('fl_first'))}</span>`;
  if (key === lineShown) return;
  lineShown = key;
  $('shapeinfo').hidden = !h;
  $('shapeinfo').innerHTML = h + `<div id="shapetext">${now}</div>`;
}
const len = (e, g) => e.c.sym.length + g.tab.length;
$('neck').addEventListener('click', e => {
  if (rt.picking) {
    // pick mode: only a highlighted root does something, it sets the run start
    const g = e.target.closest('[data-pick]');
    if (g) set({ start: +g.dataset.pick });
    return;
  }
  const g = e.target.closest('[data-s]');
  if (!g) return;
  const s = +g.dataset.s,
    f = +g.dataset.f;
  pluck(OPEN[s] + f);
  bendPick(s, f);
  if (g.dataset.start) look({ pstart: g.dataset.start });
  if (!rt.playing) {
    rt.cur = [s, f];
    draw();
    setTimeout(() => {
      if (!rt.playing) {
        rt.cur = null;
        draw();
      }
    }, 400);
  }
});
