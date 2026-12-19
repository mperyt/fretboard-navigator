// Neckster: the header (what I study): the app bar text, View, Scale, Tonic, Note names and the Degrees switch,
// and under the neck the scale degrees and the chords in the key.
import { TON, SC, NN, pretty, prettyD, tonicName, model } from './music.js';
import { $, esc, seg, menu } from './ui-kit.js';
import { st, save, rt } from './state.js';
import { soundChip } from './prog-play.js';
import { L, H } from './i18n.js';
import { labRef, refText, legend } from './neck.js';
import { set, draw } from './app.js';
export function headerUi(m) {
  $('now').textContent = pretty(m.names[0]) + ' ' + L('scl_' + st.sc);
  $('noteline').textContent = m.s.idx.map(i => pretty(m.names[i])).join('  ');
  seg(
    'tonic',
    TON.map((n, i) => [i, pretty(tonicName(i, st.sc))]),
    st.t,
    v => set({ t: +v, start: 0, chord: -1 }),
  );
  seg(
    'scale',
    Object.keys(SC).map(k => [k, L('sc_' + k)]),
    st.sc,
    v => set({ sc: v, chord: -1 }),
  );
  seg(
    'view',
    [
      ['map', L('v_map'), H('map')],
      ['one', L('v_one'), H('one')],
      ['run', L('v_run'), H('runview')],
      ['prog', L('v_prog'), H('prog')],
    ],
    st.view,
    v => set({ view: v }),
  );
  seg(
    'nn',
    [
      ['abc', 'A B C'],
      ['solf', 'Do Ré Mi'],
    ],
    NN,
    v => set({ nn: v }),
  );
  labUi(m);
}
// The neck's labels: Labels (Notes, Intervals, Both) and Relative to (Scale tonic, Chord root). Changing them only
// redraws the neck and its legend: playback goes on (no set()).
function relabel(p) {
  Object.assign(st, p);
  save();
  const m = model(st);
  labUi(m);
  legend(m, m.s.idx.length === 7);
  draw();
}
// D: from Notes to the last numeric mode (Intervals or Both) and back.
export function toggleLab() {
  relabel({ lab: st.lab === 'n' ? st.labn : 'n' });
}
export function labUi(m) {
  const lab = $('labsel'),
    lt = { n: L('lab_n'), d: L('lab_iv'), b: L('lab_b') }[st.lab];
  lab.dataset.v = st.lab;
  const lm = menu(lab, {
    items: [
      ['n', L('lab_n')],
      ['d', L('lab_iv')],
      ['b', L('lab_b')],
    ],
    value: st.lab,
    label: L('labels'),
    text: L('labels') + L('colon') + lt,
    short: lt,
    tip: L('kt', { t: L('t_labels'), k: 'D' }),
    onSelect: v => relabel(v === 'n' ? { lab: v } : { lab: v, labn: v }),
  });
  lm.btn.setAttribute('aria-label', L('labels') + L('colon') + lt);
  lm.btn.setAttribute('aria-keyshortcuts', 'D');
  refUi(m);
}
let shownRef = null;
// Relative to: hidden with note names only (the choice is kept); its text is the live reference ("Chord · E").
// Called on every draw, so it follows the chord while a progression plays; the legend is redrawn only when the
// reference changes.
export function refUi(m = model(st)) {
  const host = $('refsel'),
    R = labRef(st, m),
    now = refText(st, m, R);
  host.hidden = !R.num;
  host.dataset.v = st.ref;
  const rm = menu(host, {
    items: [
      ['scale', L('ref_scale')],
      ['chord', L('ref_chord') + (R.ch ? '' : ' ' + L('ref_nochord'))],
    ],
    value: st.ref,
    label: L('relto'),
    text: L('relto') + L('colon') + now,
    short: now,
    tip: L('t_ref') + (R.ch ? '' : ' ' + L(st.view === 'prog' ? 't_ref_none_prog' : 't_ref_none')),
    onSelect: v => relabel({ ref: v }),
  });
  rm.btn.setAttribute(
    'aria-label',
    L('relto') +
      L('colon') +
      (R.ref ? L('ref_chord_aria', { c: R.ref.sym || R.ref.name, r: pretty(R.ref.rname) }) : now),
  );
  const k = R.num + '|' + now + '|' + !!R.ref;
  if (shownRef !== null && k !== shownRef && $('legref')) {
    shownRef = k;
    legend(m, m.s.idx.length === 7);
    return;
  }
  shownRef = k;
}
// The (i) buttons of the header and the strip: their tooltips.
export function headerTips(m) {
  const TT = {
    view: st.view === 'run' ? H('runview') : H(st.view),
    scale: pretty(m.names[0]) + ' ' + L('scl_' + st.sc) + ': ' + m.s.idx.map(i => prettyD(m.dn[i])).join(' ') + '.',
    nn: L('t_nn'),
    chart: L('t_chart'),
  };
  Object.entries(TT).forEach(([k, t]) => {
    const el = $('tip-' + k);
    if (el) el.dataset.tip = t;
  });
}
// Under the neck: the scale degrees and the chords in the key.
export function scaleInfo(m, seven) {
  const idx = m.s.idx;
  // the table stays anchored to the scale, whatever the neck's labels are measured from
  $('degh').textContent = L('degrees_h') + ' · ' + pretty(m.names[0]) + ' ' + L('scl_' + st.sc);
  $('deg').innerHTML =
    `<tr><th>${esc(L('degree'))}</th>${idx.map(i => `<td>${prettyD(m.dn[i])}</td>`).join('')}</tr><tr><th>${esc(L('note'))}</th>${idx.map(i => `<td><b>${pretty(m.names[i])}</b></td>`).join('')}</tr>`;
  const ivs = idx.map(i => m.par[i]).concat(12),
    stp = ivs.slice(1).map((v, k) => v - ivs[k]);
  $('steps').textContent = L('steps', { x: stp.join('-') });
  $('chordhelp').textContent =
    (seven ? '' : L(m.s.par === 'maj' ? 'parentmaj' : 'parentmin')) +
    L(st.view === 'prog' ? 'chordhelp_prog' : 'chordhelp');
  seg(
    'chords',
    [[-1, esc(L('none'))]].concat(m.chords.map((c, i) => [i, `${c.name}<small>${c.rn}</small>`])),
    st.chord,
    v => {
      // a chord sounds once, as a chip click in Progression does (one bar), but not when it stops playback
      const i = +v,
        busy = rt.playing || rt.P;
      set({ chord: i });
      if (!busy && i >= 0) soundChip({ c: m.chords[i], beats: st.bpb });
    },
  );
  // a chord from the parent key over a pentatonic may have tones outside the scale: say which are where
  const c = st.chord >= 0 ? m.chords[st.chord] : null,
    inS = c ? c.pcs.filter(pc => m.deg[pc]).map(pc => c.nm[pc]) : [],
    out = c ? c.pcs.filter(pc => !m.deg[pc]).map(pc => c.nm[pc]) : [];
  $('chordnotes').textContent = !c
    ? ''
    : out.length
      ? L('chordsplit', { c: c.name, x: inS.join(', ') || '–', y: out.join(', ') })
      : c.name + ': ' + c.notes.join('  ');
}
