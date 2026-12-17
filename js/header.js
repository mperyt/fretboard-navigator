// Neckster: the header (what I study): the app bar text, View, Scale, Tonic, Note names and the Degrees switch,
// and under the neck the scale degrees and the chords in the key.
import { TON, SC, NN, pretty, prettyD, tonicName } from './music.js';
import { $, esc, seg } from './ui-kit.js';
import { st } from './state.js';
import { L, H } from './i18n.js';
import { set } from './app.js';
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
  const deg = $('degsw');
  deg.setAttribute('aria-checked', String(st.lab === 'd'));
  deg.dataset.tip = L('kt', { t: L('t_lab_d'), k: 'D' });
  deg.onclick = () => set({ lab: st.lab === 'd' ? 'n' : 'd' });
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
  $('deg').innerHTML =
    `<tr><th>${esc(L('degree'))}</th>${idx.map(i => `<td>${prettyD(m.dn[i])}</td>`).join('')}</tr><tr><th>${esc(L('note'))}</th>${idx.map(i => `<td><b>${pretty(m.names[i])}</b></td>`).join('')}</tr>`;
  const ivs = idx.map(i => m.par[i]).concat(12),
    stp = ivs.slice(1).map((v, k) => v - ivs[k]);
  $('steps').textContent = L('steps', { x: stp.join('-') });
  $('chordhelp').textContent = (seven ? '' : L(m.s.par === 'maj' ? 'parentmaj' : 'parentmin')) + L('chordhelp');
  seg(
    'chords',
    [[-1, esc(L('none'))]].concat(m.chords.map((c, i) => [i, `${c.name}<small>${c.rn}</small>`])),
    st.chord,
    v => set({ chord: +v }),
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
