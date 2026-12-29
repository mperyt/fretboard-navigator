// Neckster: the header (what I study): the name and the four views as tabs, then four captioned fields (Tonic,
// Scale or mode, Show on fretboard, Measure intervals from) and the Preferences gear (language, note names); and
// under the neck the scale degrees and the chords in the key. fitHeader() lays the header out on one, two or three
// rows from what fits (content-driven, so long French texts get room).
import { TON, SC, FAM, DEGN, NN, pretty, prettyD, prettyIv, tonicName, tonicScale, model, ivLabel } from './music.js';
import { $, esc, seg, picker, popover } from './ui-kit.js';
import { st, save, rt } from './state.js';
import { soundChip, hushChip } from './prog-play.js';
import { L, H, LANGS } from './i18n.js';
import { labRef, legend, dotMark, dotCol } from './neck.js';
import { set, draw } from './app.js';
import { icon } from './icons.js';

const VIEWS = ['map', 'one', 'run', 'prog'],
  vtip = v => H(v === 'run' ? 'runview' : v);
// set() redraws the controls: put the focus back on the one that was used
const refocus = (id, v) => {
  const b = $(id).querySelector(`[data-v="${v}"]`);
  if (b) b.focus();
};
// The views: tabs (role tab, the current one selected, arrow keys move between them, Enter or a click opens one).
$('view').addEventListener('click', e => {
  const b = e.target.closest('[role=tab]');
  if (!b || b.dataset.v === st.view) return;
  set({ view: b.dataset.v });
  refocus('view', b.dataset.v);
});
$('view').addEventListener('keydown', e => {
  const T = [...$('view').querySelectorAll('[role=tab]')],
    i = T.indexOf(document.activeElement),
    k = e.key;
  if (i < 0 || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(k)) return;
  e.preventDefault();
  e.stopPropagation(); // never the shapes' ← →
  const j = k === 'Home' ? 0 : k === 'End' ? T.length - 1 : (i + (k === 'ArrowRight' ? 1 : -1) + T.length) % T.length;
  T[j].focus();
});
// Preferences: the gear opens a small panel with the language and the note names.
// In Progression's short landscape column the header scrolls: the panel is placed over it.
popover($('prefsbtn'), $('prefs'), $('prefwrap'), {
  focus: () => $('prefs').querySelector('[aria-pressed=true]'),
  anchor: () => document.documentElement.classList.contains('pside'),
});

// The note the two label menus show as an example: the current chord's third (else its second tone), with no chord
// the scale's third. name: as drawn on the neck.
function sample(m, ch) {
  let pc = ch ? ch.pcs.find(p => /3$/.test((ch.iv && ch.iv[p]) || '')) : undefined;
  if (pc == null && ch) pc = ch.pcs[1];
  if (pc == null) {
    const i = m.s.idx.find(k => /3$/.test(m.dn[k]));
    pc = (st.t + m.par[i != null ? i : m.s.idx[1]]) % 12;
  }
  const d = m.deg[pc];
  return { pc, name: d ? pretty(d.name) : (ch && ch.nm[pc]) || '' };
}
const dotSvg = (LB, name, iv, col) =>
  `<svg class="pk-dot" viewBox="0 0 36 36" width="36" height="36" aria-hidden="true">${dotMark(18, 18, LB, name, iv, col)}</svg>`;
const optHtml = (dot, t, d) =>
  `${dot}<span class="pk-o"><span class="pk-l">${esc(t)}</span>${d ? `<span class="pk-d">${esc(d)}</span>` : ''}</span>`;
const keyName = m => pretty(m.names[0]) + ' ' + L('scl_' + st.sc);

export function headerUi(m) {
  $('view').setAttribute('aria-label', L('view'));
  $('view').innerHTML = VIEWS.map(
    v =>
      `<button type="button" role="tab" data-v="${v}" aria-selected="${v === st.view}" tabindex="${v === st.view ? 0 : -1}" data-tip="${esc(vtip(v))}">${esc(L('v_' + v))}</button>`,
  ).join('');
  // on a narrow window the tabs give way to a field with the current view
  picker($('viewpick'), {
    caption: L('view'),
    value: L('v_' + st.view),
    ghosts: VIEWS.map(v => L('v_' + v)),
    sel: st.view,
    groups: [{ items: VIEWS.map(v => ({ v, text: L('v_' + v) })) }],
    closeLabel: L('close'),
    onSelect: v => set({ view: v }),
  });
  // Tonic: a grid of the 12 tonics, spelled for the scale
  const tn = i => pretty(tonicName(i, tonicScale(st)));
  $('tonic').dataset.v = st.t;
  picker($('tonic'), {
    caption: L('tonic'),
    value: tn(st.t),
    ghosts: TON.map((x, i) => tn(i)),
    sel: st.t,
    cols: 4,
    groups: [{ items: TON.map((x, i) => ({ v: i, text: tn(i) })) }],
    tip: L('t_tonic'),
    closeLabel: L('close'),
    onSelect: v => set({ t: +v, start: 0, chord: -1 }),
  });
  // Scale or mode: grouped by family (SC's fam, in FAM's order), each with its formula and its notes from this tonic
  const fams = FAM.concat([...new Set(Object.values(SC).map(s => s.fam))].filter(f => f && !FAM.includes(f)));
  const scItem = k => {
    const s = SC[k],
      mm = model({ ...st, sc: k }),
      al = L('alias_' + k),
      alias = al !== 'alias_' + k ? al : '';
    return {
      v: k,
      text: L('sc_' + k),
      html: `<span class="pk-o"><span class="pk-l">${esc(L('sc_' + k))}${alias ? ` <span class="pk-al">(${esc(alias)})</span>` : ''}</span><span class="pk-d pk-f">${s.idx.map(i => prettyD(DEGN[s.par][i])).join(' ')}</span><span class="pk-d">${s.idx.map(i => pretty(mm.names[i])).join(' ')}</span></span>`,
    };
  };
  $('scale').dataset.v = st.sc;
  picker($('scale'), {
    caption: L('scalemode'),
    value: L('sc_' + st.sc),
    ghosts: Object.keys(SC).map(k => L('sc_' + k)),
    sel: st.sc,
    groups: fams.map(f => ({
      title: L('fam_' + f),
      items: Object.keys(SC)
        .filter(k => (SC[k].fam || 'dia') === f)
        .map(scItem),
    })),
    // in Progression: the scale is what I practise, the chart keeps its chords
    foot: st.view === 'prog' ? `<p class="mute">${esc(L('sc_foot'))}</p>` : '',
    tip: keyName(m) + ': ' + m.s.idx.map(i => pretty(m.names[i])).join(' '),
    closeLabel: L('close'),
    onSelect: v => set({ sc: v, chord: -1 }),
  });
  // Preferences
  $('prefsbtn').dataset.tip = L('prefs');
  seg(
    'lang',
    LANGS.map(([v, , name, flag]) => [v, `${flag('p' + v)}<span lang="${v}">${name}</span>`]),
    st.lang,
    v => {
      if (v === st.lang) return;
      set({ lang: v });
      refocus('lang', v);
    },
  );
  seg(
    'nn',
    [
      ['abc', 'A B C'],
      ['solf', 'Do Ré Mi'],
    ],
    NN,
    v => {
      if (v === NN) return;
      set({ nn: v });
      refocus('nn', v);
    },
  );
  sumSet('keysum', L('sum_key'), keyName(m));
  labUi(m);
}
// On a phone (html.cmp) the four fields hide behind two summaries: the key ("A natural minor") opens Tonic and
// Scale or mode, the labels ("Intervals from scale tonic A") open Show on fretboard and Measure intervals from. Each
// is a disclosure: it shows its fields under the header row, a second press (or Esc) hides them again.
function sumSet(id, cap, val) {
  const b = $(id),
    h = `<span class="pk-txt"><span class="pk-cap">${esc(cap)}</span><span class="sum-v">${esc(val)}</span></span>${icon('expand_more')}`;
  if (b.innerHTML !== h) b.innerHTML = h;
}
function labSum(m, R) {
  if (!R.num) return L('lab_n');
  const r = R.ref
    ? L('sum_root', { n: pretty(R.ref.rname) })
    : L('sum_ton', { n: pretty(m.names[0]) }) + (R.fb ? ' ' + L('ref_nochord') : '');
  return L(st.lab === 'b' ? 'sum_b' : 'sum_iv', { r });
}
function openSum(k) {
  const f = $('fields');
  f.dataset.open = k;
  f.classList.toggle('open', !!k);
  $('keysum').setAttribute('aria-expanded', String(k === 'key'));
  $('labsum').setAttribute('aria-expanded', String(k === 'lab'));
  // short landscape in Progression: the header scrolls in its column, the fields just opened are brought into view
  if (k && document.documentElement.classList.contains('pside')) $('hd').scrollTop = $('hd').scrollHeight;
}
openSum('');
$('keysum').onclick = () => openSum($('fields').dataset.open === 'key' ? '' : 'key');
$('labsum').onclick = () => openSum($('fields').dataset.open === 'lab' ? '' : 'lab');
$('fields').addEventListener('keydown', e => {
  const k = $('fields').dataset.open;
  if (e.key !== 'Escape' || !k || !document.documentElement.classList.contains('cmp')) return;
  e.stopPropagation();
  openSum('');
  $(k === 'key' ? 'keysum' : 'labsum').focus();
});
// The header on one row (tabs, fields and gear), else the fields on a row of their own (.wrap), the tabs replaced
// by the view field when they do not fit beside the name and the gear (.narrow), and the fields two by two when
// they do not fit on one row (.fgrid). Measured, not set by window widths, so it follows the texts.
// It measures only when the width or the header's texts changed (a needless relayout would move the page).
let fitW = 0,
  fitK = '';
export function fitHeader(force) {
  const hd = $('hd'),
    nav = $('nav'),
    R = el => el.getBoundingClientRect(),
    // the captions, the tabs and every value a field keeps room for (not the reference that follows the chord)
    key = [innerWidth, $('refsel').hidden]
      .concat([...nav.querySelectorAll('h1, [role=tab], .pk-cap, .pk-ghost')].map(e => e.textContent))
      .concat(document.documentElement.className, $('keysum').textContent)
      .join('|');
  if (key === fitK && force !== true) return;
  fitK = key;
  hd.classList.remove('wrap', 'narrow', 'fgrid');
  fitW = innerWidth;
  // a phone: the name, the View field and the gear, the two summaries on the next row; in short landscape all on
  // one row when the summaries fit there whole. The phone's classes are never taken off to measure: the desktop header
  // is wider than a phone, and the browser would then move the page back to its top.
  if (document.documentElement.classList.contains('cmp')) {
    const land =
      document.documentElement.classList.contains('cmp-l') && !document.documentElement.classList.contains('pside');
    hd.classList.add('cmpnav');
    hd.classList.toggle('row', land);
    if (!land) return;
    const cut = [...nav.querySelectorAll('.sum-v')].some(e => e.scrollWidth > e.clientWidth + 1);
    if (cut || R($('prefwrap')).right > R(nav).right + 0.5) hd.classList.remove('row');
    return;
  }
  hd.classList.remove('cmpnav', 'row');
  const right = R(nav).right + 0.5;
  if (R($('prefwrap')).right <= right) return;
  hd.classList.add('wrap');
  const tabs = $('view');
  if (tabs.scrollWidth > tabs.clientWidth + 1) hd.classList.add('narrow');
  const last = [...$('fields').children].filter(e => !e.hidden && e.getClientRects().length && e.id).pop();
  if (last && R(last).right > right) hd.classList.add('fgrid');
}
new ResizeObserver(() => {
  if (innerWidth !== fitW) fitHeader();
}).observe(document.documentElement);
if (document.fonts) {
  document.fonts.ready.then(() => fitHeader(true));
  document.fonts.addEventListener('loadingdone', () => fitHeader(true));
}
// The neck's labels: Show on fretboard (Notes, Intervals, both) and Measure intervals from (Scale tonic, Chord
// root). Changing them only redraws the neck and its legend: playback goes on (no set()).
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
const LABK = { n: 'lab_n', d: 'lab_iv', b: 'lab_b' };
export function labUi(m) {
  const R = labRef(st, m),
    S = sample(m, R.ch),
    iv = prettyIv(ivLabel(S.pc, m, R.ref, R.ch)),
    col = dotCol(m, S.pc, R.ref),
    host = $('labsel');
  host.dataset.v = st.lab;
  const lm = picker(host, {
    caption: L('labels'),
    value: L(LABK[st.lab]),
    ghosts: Object.values(LABK).map(k => L(k)),
    sel: st.lab,
    groups: [
      {
        items: ['n', 'd', 'b'].map(v => ({
          v,
          text: L(LABK[v]),
          html: optHtml(dotSvg(v, S.name, iv, col), L(LABK[v]), L(LABK[v] + '_d')),
        })),
      },
    ],
    tip: L('kt', { t: L('t_labels'), k: 'D' }),
    closeLabel: L('close'),
    onSelect: v => relabel(v === 'n' ? { lab: v } : { lab: v, labn: v }),
  });
  lm.btn.setAttribute('aria-keyshortcuts', 'D');
  refUi(m);
  fitHeader();
}
let shownRef = null;
// Measure intervals from: hidden with note names only (the choice is kept). Its value is the reference in use: the
// scale tonic, or the root of the chord whose rings are drawn (never the dashed next chord); with no chord, Chord
// root is shown but cannot be chosen, and a choice of it made before is kept until a chord comes back.
// Called on every draw, so it follows the chord while a progression plays; the field keeps room for its longest
// value, so its width does not change between beats; the legend is redrawn only when the reference changes.
export function refUi(m = model(st)) {
  const host = $('refsel'),
    R = labRef(st, m),
    ch = R.ch,
    S = sample(m, ch),
    ton = pretty(m.names[0]),
    vs = L('ref_scale_v', { n: ton }),
    vc = ch ? L('ref_chord_v', { n: pretty(ch.rname) }) : L('ref_chord'),
    ivT = prettyIv(ivLabel(S.pc, m, null, ch)),
    ivC = ch ? prettyIv(ivLabel(S.pc, m, ch, ch)) : '',
    csym = ch ? ch.sym || ch.name : '';
  host.hidden = !R.num;
  host.dataset.v = st.ref;
  sumSet('labsum', L('labels'), labSum(m, R));
  const value = R.ref ? vc : vs;
  picker(host, {
    caption: L('relto'),
    value,
    ghosts: [vs, L('ref_chord_v', { n: NN === 'solf' ? 'Sol♯' : 'G♯' })],
    sel: R.ref ? 'chord' : 'scale',
    always: true,
    groups: [
      {
        items: [
          {
            v: 'scale',
            text: vs,
            html: optHtml(dotSvg('b', S.name, ivT, dotCol(m, S.pc, null)), vs, L('ref_scale_d', { n: ton })),
          },
          ch
            ? {
                v: 'chord',
                text: vc,
                html: optHtml(dotSvg('b', S.name, ivC, dotCol(m, S.pc, ch)), vc, L('ref_chord_d', { c: csym })),
              }
            : {
                v: 'chord',
                text: vc,
                dis: true,
                html: optHtml(
                  '<svg class="pk-dot" viewBox="0 0 36 36" width="36" height="36" aria-hidden="true"><circle cx="18" cy="18" r="13" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="3 3" opacity=".6"/></svg>',
                  vc,
                  L(st.view === 'prog' ? 'ref_need_prog' : 'ref_need'),
                ),
              },
        ],
      },
    ],
    foot: ch ? `<p>${esc(L('ref_ex', { n: S.name, a: ivT, k: keyName(m), b: ivC, c: csym }))}</p>` : '',
    label:
      L('relto') + L('colon') + value + (R.ref ? ', ' + L('ref_chord_aria', { c: csym, r: pretty(R.ref.rname) }) : ''),
    tip: L('t_ref') + (ch ? '' : ' ' + L(st.view === 'prog' ? 't_ref_none_prog' : 't_ref_none')),
    closeLabel: L('close'),
    onSelect: v => {
      if (v !== st.ref) relabel({ ref: v });
    },
  });
  const k = R.num + '|' + value + '|' + !!R.ref + '|' + R.fb;
  if (shownRef !== null && k !== shownRef && $('legref')) {
    shownRef = k;
    legend(m, m.s.idx.length === 7);
    return;
  }
  shownRef = k;
}
// The (i) buttons of Preferences and the strip: their tooltips.
export function headerTips(m) {
  const TT = {
    nn: L('t_nn'),
    chart: L('t_chart'),
  };
  Object.entries(TT).forEach(([k, t]) => {
    const el = $('tip-' + k);
    if (el) el.dataset.tip = t;
  });
}
// A chord of the key (-1: none), from Chords in the key or the toolbar's Chords menu on a phone: it sounds once, as a
// chip click in Progression does (one bar), but not when it stops playback.
export function pickChord(i) {
  const m = model(st),
    busy = rt.playing || rt.P;
  set({ chord: i });
  if (i < 0) hushChip();
  if (!busy && i >= 0) soundChip({ c: m.chords[i], beats: st.bpb });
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
    v => pickChord(+v),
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
