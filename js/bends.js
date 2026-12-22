// Neckster: Bend targets (Progression and Neck map): the toggle and, under the neck, the line that explains one cue.
// Which notes to bend and how far: bendsAt and bendTargets in music.js; the cues are drawn by drawNeck, which leaves
// what it drew in rt.bends. Nothing here plays a sound or stops one.
import { model, pretty } from './music.js';
import { $, esc } from './ui-kit.js';
import { st, save, rt } from './state.js';
import { L, strLab } from './i18n.js';
import { legend, bendMark, bendW } from './neck.js';
import { draw } from './app.js';
export const bendsOn = S => !!S.bends && (S.view === 'prog' || S.view === 'map');
// The note explained, 'string-fret' or null, and the chord it was chosen for: a new chord clears it.
let sel = null,
  selFor = '',
  shown = '';
const cues = () => (rt.bends ? rt.bends.list : []),
  keyOf = b => b.s + '-' + b.f;
// The two toggles of the one setting: with the chord display controls in Progression, by Chords in the key in Neck map.
export function bendUi() {
  for (const id of ['pbend', 'mbend']) {
    const b = $(id);
    b.setAttribute('aria-pressed', String(!!st.bends));
    b.setAttribute('aria-label', L('bends'));
    b.dataset.tip = L('bends') + '. ' + L('t_bends');
    b.onclick = toggle;
  }
  $('mbend').hidden = st.view !== 'map';
}
function toggle() {
  st.bends = !st.bends;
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
      const w = bendW([t.d]) + 2,
        text = L('bend_say', {
          a: from,
          b: pretty(t.name),
          d: L('bend_d' + t.d),
          f: L('fn_' + t.fn),
          c: c.sym || c.name,
        }),
        ref = b.f + t.d <= 22 ? ' ' + L('bend_ref', { n: b.f + t.d }) : '';
      return `<span class="bendopt"><svg width="${w}" height="18" viewBox="-1 -1 ${w} 18" aria-hidden="true">${bendMark(0, 0, [t.d])}</svg><span>${esc(text)}<span class="bendref">${esc(ref)}</span></span></span>`;
    })
    .join('');
}
// The line under the neck, called on every draw: the note explained, else why there is no cue, else what to do.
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
  const cur = B.c ? B.c.sym || B.c.name : '';
  if (cur !== selFor) sel = null;
  selFor = cur;
  const b = B.list.find(x => keyOf(x) === sel);
  if (!b) sel = null;
  const h = b
    ? `<span class="vh">${esc(L('bend_at', { s: strLab(b.s), n: b.s + 1, f: b.f }))} </span>` + explain(b, B.c)
    : `<span>${esc(
        L(
          !B.c
            ? st.view === 'prog'
              ? 'bend_nochord_prog'
              : 'bend_nochord'
            : B.filter
              ? 'bend_filter'
              : B.list.length
                ? 'bend_hint'
                : 'bend_none',
          { c: cur },
        ),
      )}</span>`;
  el.tabIndex = B.list.length ? 0 : -1;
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
