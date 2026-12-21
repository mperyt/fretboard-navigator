// Neckster: Progression, Practice: the chart in one row (its name and where playback is, the chords in a single strip
// that scrolls sideways, Follow current chord, Edit chart), and the switch between Practice and Edit chart. Practice
// and Edit chart are two ways to show the same progression: one selection (rt.progSel), one playback (rt.P), one
// timeline (timeline() in music.js). Switching never starts or stops playback.
import { timeline, tlAt, tlNext, BUILTIN, presetModified } from './music.js';
import { $, esc } from './ui-kit.js';
import { st, save, rt } from './state.js';
import { L } from './i18n.js';
import { ui } from './app.js';
import { selectChord, chartDraft, beatsText } from './view-prog.js';
// The timeline drawn in the strip; follow: the strip keeps the chord playing in view (scrolling the strip by hand
// while playing stops it, Follow current chord brings it back); auto: until then, a scroll of the strip is ours.
let TL = null,
  follow = true,
  auto = 0,
  shownK = null;
// The presentation shown: an empty chart is always edited; else the choice made with Edit chart and Back to
// practice (st.pview), Practice when none was made yet.
export function pview() {
  if (!rt.PROG) return 'edit';
  return st.pview === 'edit' ? 'edit' : 'practice';
}
// The chart's name: the chosen preset (in italics with an asterisk once changed), else "Chord chart".
function chartName() {
  const mine = st.presets[st.psel],
    b = BUILTIN.find(x => 'b:' + x.id === st.psel),
    name = mine ? mine.name : b ? L('pr_' + b.id) : '';
  return { name: name || L('pp_untitled'), mod: !!name && presetModified(st) };
}
const cells = () => [...$('pprow').children];
const cell = k => $('pprow').querySelector(`.pc[data-k="${k}"]`);
// Where an event sits, for its label: "bar 3", "bar 16, beat 3" or "bars 3 to 4".
function where(e) {
  const endBar = Math.floor((e.end - 1e-9) / st.bpb) + 1;
  if (endBar > e.bar) return L('pp_bars', { a: e.bar, b: endBar });
  return e.beat === 1 ? L('pp_bar', { a: e.bar }) : L('pp_barbeat', { a: e.bar, b: e.beat });
}
// Called by progUi() on every ui(): shows Practice or the editor, and builds the strip (not on every beat).
export function practiceUi() {
  if (!st.chips.length) st.pview = 'edit'; // an empty chart opens in Edit chart, and stays there once chords come
  const pr = pview() === 'practice';
  $('stripwrap').classList.toggle('practice', pr);
  $('prac').hidden = !pr;
  const back = $('ppback');
  back.disabled = !rt.PROG;
  back.dataset.tip = rt.PROG ? L('t_ppback') : L('pp_nochips');
  $('ppedit').dataset.tip = L('t_ppedit');
  $('ppfollow').dataset.tip = L('pp_follow');
  if (!pr) {
    TL = null;
    return;
  }
  TL = timeline(rt.PROG, st.bpb);
  const nm = chartName();
  $('ppname').textContent = nm.name + (nm.mod ? ' *' : '');
  $('ppname').classList.toggle('mod', nm.mod);
  const had = document.activeElement && document.activeElement.closest && document.activeElement.closest('#pprow'),
    n = TL.events.length;
  $('pprow').innerHTML = TL.events
    .map(e => {
      const label = L('pp_cell', {
        n: e.k + 1,
        m: n,
        rn: e.rn,
        c: e.sym,
        b: beatsText(e.beats),
        at: where(e),
        notes: e.notes.join(' '),
      });
      const dur = Math.abs(e.beats - st.bpb) > 1e-9 ? `<small>${esc(beatsText(e.beats))}</small>` : '';
      return `<button type="button" class="pc${e.beat === 1 ? ' bs' : ''}" data-k="${e.k}" style="--g:${+e.beats.toFixed(3)}" tabindex="-1" aria-pressed="false" aria-label="${esc(label)}"><span class="pc-top"><span class="pc-at">${e.beat === 1 ? e.bar : e.bar + '.' + e.beat}</span><span class="pc-rn">${esc(e.rn)}</span></span><span class="pc-sym">${esc(e.sym)}${dur}</span><span class="pc-pr"></span></button>`;
    })
    .join('');
  shownK = null;
  markPractice();
  if (had) {
    const c = cell(+had.dataset.k) || cell(rt.progSel);
    if (c) c.focus({ preventScroll: true });
  }
}
// The chord playing (or selected, stopped) and the next one; called when either changes, not on every frame.
export function markPractice() {
  if (!TL || $('prac').hidden) return;
  const P = rt.P,
    n = TL.events.length,
    cur = P ? P.idx : Math.min(rt.progSel, n - 1),
    // during the count-in: the chord Play starts on is the next one; at the end of the chart without loop, none
    nk = P && cur < 0 ? P.first : cur >= 0 ? (tlNext(TL, cur, st.ploop) || { k: -1 }).k : -1,
    focusK = cur >= 0 ? cur : P ? P.first : 0;
  cells().forEach(c => {
    const k = +c.dataset.k,
      on = k === cur;
    c.classList.toggle('on', on);
    c.setAttribute('aria-pressed', String(on));
    c.classList.toggle('nx', k === nk && !on);
    c.tabIndex = k === focusK ? 0 : -1;
    if (!on || !P) c.querySelector('.pc-pr').style.width = '0';
  });
  $('ppfollow').setAttribute('aria-pressed', String(follow));
  $('ppfollow').hidden = !P; // only while playing
  // keep the chord in view when it changes (playing: only while following)
  if (focusK !== shownK && (!P || follow)) reveal(focusK, nk);
  shownK = focusK;
  if (!P) $('pppos').textContent = idleText();
  edges();
}
// A fade at an end of the strip where more chords are out of view.
function edges() {
  const sc = $('ppscroll');
  sc.classList.toggle('fl', sc.scrollLeft > 1);
  sc.classList.toggle('fr', sc.scrollLeft + sc.clientWidth < sc.scrollWidth - 1);
}
addEventListener('resize', () => TL && edges());
// Stopped: the chart's length and meter, and where Play starts when it is not the first chord.
function idleText() {
  const e = TL.events[Math.min(rt.progSel, TL.events.length - 1)],
    m = L('bpb_chip', { n: st.bpb });
  return (
    (TL.bars === 1 ? L('pp_len1', { m }) : L('pp_len', { n: TL.bars, m })) +
    (rt.progSel > 0 && e ? ' · ' + L('pp_from', { a: e.bar, b: e.beat }) : '')
  );
}
// Every frame while the progression plays (progShow): pos, the position in beats heard now, or null in the
// count-in (text: what the status line says). Only text and the progress bar change here.
export function practiceTick(pos, text) {
  if (!TL || $('prac').hidden) return;
  $('pppos').textContent = text;
  const a = pos == null ? null : tlAt(TL, pos),
    c = a && cell(a.k);
  if (c) c.querySelector('.pc-pr').style.width = Math.round(a.inEvent * 100) + '%';
}
// Scrolls the strip (never the page) so chord k, and the next one nk when they fit together, are in view; only
// when needed. Smooth unless the user asked for reduced motion.
function reveal(k, nk) {
  const sc = $('ppscroll'),
    a = cell(k);
  if (!a) return;
  const b = nk != null && nk >= 0 ? cell(nk) : null,
    l = a.offsetLeft,
    r = b && b.offsetLeft > l ? b.offsetLeft + b.offsetWidth : l + a.offsetWidth,
    w = sc.clientWidth,
    x = sc.scrollLeft;
  let to = x;
  if (r - l <= w - 16) {
    if (l < x + 8) to = l - 8;
    else if (r > x + w - 8) to = r - w + 8;
  } else if (l < x + 8 || l + a.offsetWidth > x + w - 8) to = l - 8;
  to = Math.max(0, Math.min(to, sc.scrollWidth - w));
  if (Math.abs(to - x) < 1) return;
  auto = performance.now() + 900;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  sc.scrollTo({ left: to, behavior: still ? 'auto' : 'smooth' });
}
// Play starts following again.
export function practicePlay() {
  follow = true;
  shownK = null;
}
// Scrolling the strip by hand (wheel, touch, scrollbar, keys) while playing stops following.
function browsed() {
  if (!rt.P || !follow) return;
  follow = false;
  $('ppfollow').setAttribute('aria-pressed', 'false');
}
$('ppscroll').addEventListener('wheel', browsed, { passive: true });
$('ppscroll').addEventListener('touchstart', browsed, { passive: true });
$('ppscroll').addEventListener('scroll', () => {
  edges();
  if (performance.now() > auto) browsed();
});
$('ppfollow').onclick = () => {
  follow = !follow;
  $('ppfollow').setAttribute('aria-pressed', String(follow));
  if (follow && TL) {
    const k = rt.P ? (rt.P.idx >= 0 ? rt.P.idx : rt.P.first) : rt.progSel;
    reveal(k, (tlNext(TL, k, st.ploop) || { k: -1 }).k);
  }
};
// A tap selects the chord (the neck shows it, and it sounds once) without opening the editor or starting playback;
// while the progression plays the chart cannot be changed (as in Edit chart).
$('pprow').addEventListener('click', e => {
  const c = e.target.closest('.pc');
  if (c) selectChord(+c.dataset.k, e.detail < 2);
});
// ← → Home End move between the chords (and select them when stopped, without sound); the focus stays in the strip.
$('pprow').addEventListener('keydown', e => {
  const c = e.target.closest('.pc');
  if (!c || !TL || e.altKey || e.ctrlKey || e.metaKey) return;
  const n = TL.events.length,
    k = +c.dataset.k,
    to = { ArrowLeft: k - 1, ArrowRight: k + 1, Home: 0, End: n - 1 }[e.key];
  if (to == null) return;
  e.preventDefault();
  if (to < 0 || to >= n) return;
  if (rt.P) browsed();
  else selectChord(to, false);
  const t = cell(to);
  t.focus({ preventScroll: true });
  reveal(to, null);
});
// Edit chart and Back to practice: only the presentation changes (saved), playback goes on.
function setView(v, focus) {
  st.pview = v;
  save();
  ui();
  $(focus).focus();
}
$('ppedit').onclick = () => setView('edit', 'ppback');
$('ppback').onclick = () => {
  // a chart typed as text that does not read stays as typed, with its error, until it is fixed or undone
  const err = chartDraft();
  if (err) {
    $('perr').textContent = L('pp_draft') + ' ' + err;
    return;
  }
  setView('practice', 'ppedit');
};
