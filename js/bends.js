// Neckster: Bend targets (Progression and Neck map) and Golden bend (Progression): their control and, under the neck, the line that explains one cue.
// Which notes to bend and how far: bendsAt and bendTargets in music.js; the cues are drawn by drawNeck, which leaves
// what it drew in rt.bends. Nothing here plays a sound or stops one.
import { model, pretty } from './music.js';
import { $, esc, menu } from './ui-kit.js';
import { st, save, rt } from './state.js';
import { L, strLab } from './i18n.js';
import { legend, bendMark, goldMark } from './neck.js';
import { draw } from './app.js';
// What shows in the state's view: off, cur, gold or both. Neck map has no next chord: on (any mode) is cur.
export const bendMode = S => (S.view === 'prog' ? S.bends : S.view === 'map' && S.bends !== 'off' ? 'cur' : 'off');
export const bendsOn = S => bendMode(S) !== 'off';
// The note explained, 'string-fret' or null, and the chord it was chosen for: a new chord clears it.
let sel = null,
  selFor = '',
  shown = '',
  more = false; // narrow screens: the Golden bend's second line is open
// The Golden bend shown now, or null; the notes with a cue, it included, by string and fret.
const golden = () => (rt.bends && rt.bends.gold && rt.bends.gold.pick) || null;
const cues = () => {
    const l = rt.bends ? rt.bends.list : [],
      g = golden();
    return g ? [...l, g].sort((a, b) => a.s - b.s || a.f - b.f) : l;
  },
  keyOf = b => b.s + '-' + b.f;
// The control: in Progression an icon button with the four modes in a list (with the chord display controls), in Neck
// map an on/off button by Chords in the key.
export function bendUi() {
  const names = { off: 'bm_off', cur: 'bm_cur', gold: 'bm_gold', both: 'bm_both' };
  menu($('pbend'), {
    items: Object.keys(names).map(k => [k, L(names[k])]),
    value: st.bends,
    label: L('bends'),
    title: L('bends'),
    icon: 'bend',
    on: st.bends !== 'off',
    tip: `${L('bends')} (${L(names[st.bends])}). ${L('t_bmodes')}`,
    onSelect: setMode,
  });
  const b = $('mbend');
  b.setAttribute('aria-pressed', String(bendsOn(st)));
  b.setAttribute('aria-label', L('bends'));
  b.dataset.tip = L('bends') + '. ' + L('t_bends');
  b.onclick = () => setMode(st.bends === 'off' ? st.bendm : 'off');
  b.hidden = st.view !== 'map';
}
// Redraws only: playback goes on.
function setMode(v) {
  st.bends = v;
  if (v !== 'off') st.bendm = v;
  save();
  sel = null;
  const m = model(st);
  bendUi();
  legend(m, m.s.idx.length === 7);
  draw();
}
// One cue in words: "G → G♯ · ½ step up · major third of E7 (same pitch as fret 9)", each bend after its badge.
function explain(b, c) {
  const m = model(st),
    from = pretty(m.deg[(b.to[0].pitch - b.to[0].d) % 12].name);
  return b.to
    .map(t => {
      const text = L('bend_say', {
          a: from,
          b: pretty(t.name),
          d: L('bend_d' + t.d),
          f: L('fn_' + t.fn),
          c: c.sym || c.name,
        }),
        ref = b.f + t.d <= 22 ? ' ' + L('bend_ref', { n: b.f + t.d }) : '';
      return `<span class="bendopt"><svg width="24" height="18" viewBox="-1 -1 24 18" aria-hidden="true">${bendMark(0, 8, [t.d])}</svg><span>${esc(text)}<span class="bendref">${esc(ref)}</span></span></span>`;
    })
    .join('');
}
// The Golden bend in words: what to do, then why (on narrow screens the second line opens with Details).
function goldText(G) {
  const b = G.pick,
    v = {
      c: G.c.sym,
      n: G.next.sym,
      a: pretty(b.from.name),
      b: pretty(b.to.name),
      d: L('gold_d' + b.to.d),
      f: L('fn_' + b.from.fn),
      g: L('fn_' + b.to.fn),
    },
    ref = b.f + b.to.d <= 22 ? ' ' + L('bend_ref', { n: b.f + b.to.d }) : '';
  return `<span class="goldline"><svg width="28" height="21" viewBox="-1 -1 28 21" aria-hidden="true">${goldMark(0, 9.5, b.to.d)}</svg><b>${esc(L('gold_head', v))}</b></span><span class="goldwhy">${esc(L('gold_why', v))}<span class="bendref">${esc(ref)}</span></span>`;
}
// Why no Golden bend shows.
const goldNone = G =>
  L(G.end ? 'gold_end' : G.same ? 'gold_same' : G.list.length && !G.due ? 'gold_wait' : 'gold_none', {
    c: G.c.sym,
    n: G.next ? G.next.sym : '',
  });
// The line under the neck, called on every draw: the note explained, else the Golden bend, else why there is no cue, else what to do.
// It keeps its height, so the page does not move when the chord changes, and is not announced then either (only when
// the arrow keys step through the cues).
export function bendInfo(say) {
  const el = $('bendinfo'),
    B = rt.bends;
  el.hidden = !B;
  if (!B) {
    sel = null;
    shown = '';
    return;
  }
  const cur = B.c ? B.c.sym || B.c.name : '',
    G = B.gold,
    P = golden();
  if (cur !== selFor) sel = null;
  selFor = cur;
  const b = cues().find(x => keyOf(x) === sel);
  if (!b) sel = null;
  const isGold = P && (!b || b === P),
    at = b ? `<span class="vh">${esc(L('bend_at', { s: strLab(b.s), n: b.s + 1, f: b.f }))} </span>` : '',
    say0 = !B.c
      ? st.view === 'prog'
        ? 'bend_nochord_prog'
        : 'bend_nochord'
      : B.filter
        ? 'bend_filter'
        : B.list.length
          ? 'bend_hint'
          : 'bend_none',
    h = isGold
      ? at + goldText(G)
      : b
        ? at + explain(b, B.c)
        : `<span>${esc(G && bendMode(st) === 'gold' ? goldNone(G) : L(say0, { c: cur }))}</span>`;
  el.classList.toggle('golden', bendMode(st) === 'gold' || bendMode(st) === 'both');
  el.classList.toggle('more', more);
  $('bendmore').hidden = !isGold;
  $('bendmore').setAttribute('aria-expanded', String(more));
  el.tabIndex = cues().length ? 0 : -1;
  el.setAttribute('aria-label', L('bend_line'));
  if (h !== shown) {
    $('bendtext').setAttribute('aria-live', say ? 'polite' : 'off');
    $('bendtext').innerHTML = shown = h;
  }
  document.querySelectorAll('#bends .bend').forEach(g => g.classList.toggle('on', g.dataset.k === sel));
}
// Explains the note at string s, fret f; a note with no cue clears the line.
export function bendPick(s, f) {
  if (!rt.bends) return;
  sel = s + '-' + f;
  bendInfo();
}
// The mouse over a note with a cue explains it, until another one or the next chord.
$('neck').addEventListener('pointerover', e => {
  const g = rt.bends && e.pointerType === 'mouse' && e.target.closest('[data-s]');
  if (g && cues().some(b => keyOf(b) === g.dataset.s + '-' + g.dataset.f)) bendPick(g.dataset.s, g.dataset.f);
});
// While a Golden bend shows, the end of an inspection (the mouse leaves the note, the line loses the focus) brings its
// explanation back; on a touch screen a tap on any other note does.
const endLook = () => {
  if (!golden() || sel == null) return;
  sel = null;
  bendInfo();
};
$('neck').addEventListener('pointerout', e => {
  const g = e.pointerType === 'mouse' && e.target.closest('[data-s]');
  if (g && !g.contains(e.relatedTarget)) endLook();
});
$('bendinfo').addEventListener('focusout', endLook);
$('bendmore').onclick = () => {
  more = !more;
  bendInfo();
};
// The line has the focus: ← → Home End step through the cues, string by string (kept from the shortcuts).
$('bendinfo').addEventListener('keydown', e => {
  const l = cues(),
    i = l.findIndex(b => keyOf(b) === sel),
    to = { ArrowLeft: i < 0 ? l.length - 1 : Math.max(0, i - 1), ArrowRight: i + 1, Home: 0, End: l.length - 1 }[e.key];
  if (to == null || e.ctrlKey || e.metaKey || e.altKey) return;
  e.preventDefault();
  e.stopPropagation();
  if (!l.length) return;
  sel = keyOf(l[Math.min(to, l.length - 1)]);
  bendInfo(true);
});
