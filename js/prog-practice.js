// Neckster: Progression, Practice: the chart in one row (its name and where playback is, the chords in a single strip
// that scrolls sideways, Follow current chord), and the Practice / Edit switch (#pmsw) at the upper left of the
// Progression area, in the same place in both modes. Practice and Edit are two ways to show the same progression: one
// selection (rt.progSel), one playback (rt.P), one timeline (timeline() in music.js). Switching never starts or stops
// playback.
import { timeline, tlAt, tlNext, BUILTIN, presetModified } from './music.js';
import { $, esc, menu } from './ui-kit.js';
import { st, save, rt } from './state.js';
import { L } from './i18n.js';
import { ui } from './app.js';
import { compact } from './pan.js';
import { arrange, phoneMark, phoneTick, chartUi, shortPos } from './prog-phone.js';
import {
  selectChord,
  chartDraft,
  openText,
  beatsText,
  presetItems,
  presetActions,
  pickPreset,
  transposeMenu,
} from './view-prog.js';
// The timeline drawn in the strip; follow: the strip keeps the chord playing in view (browsing the strip sideways by
// hand while playing stops it, Follow current chord brings it back); shownK: the chord last kept in view.
let TL = null,
  follow = true,
  shownK = null,
  drawn = ''; // the chart the strip was last drawn for
// The presentation shown: an empty chart is always edited; else the choice made with the switch (st.pview),
// Practice when none was made yet.
export function pview() {
  if (!rt.PROG) return 'edit';
  return st.pview === 'edit' ? 'edit' : 'practice';
}
// The chart's name: the chosen preset (with an asterisk once changed), else "Chord chart".
export function chartName() {
  const mine = st.presets[st.psel],
    b = BUILTIN.find(x => 'b:' + x.id === st.psel),
    name = mine ? mine.name : b ? L('pr_' + b.id) : '';
  return { name: name || L('pp_untitled'), mod: !!name && presetModified(st) };
}
const cells = () => [...$('pprow').children];
const cell = k => $('pprow').querySelector(`.pc[data-k="${k}"]`);
// Where an event sits, for its label: "bar 3", "bar 16, beat 3" or "bars 3 to 4".
export function where(e) {
  const endBar = Math.floor((e.end - 1e-9) / st.bpb) + 1;
  if (endBar > e.bar) return L('pp_bars', { a: e.bar, b: endBar });
  return e.beat === 1 ? L('pp_bar', { a: e.bar }) : L('pp_barbeat', { a: e.bar, b: e.beat });
}
// An event said in full: its number, numeral, symbol, length, place and notes (n: how many there are).
const cellLabel = (e, n) =>
  L('pp_cell', { n: e.k + 1, m: n, rn: e.rn, c: e.sym, b: beatsText(e.beats), at: where(e), notes: e.notes.join(' ') });
// The chart's name opens the presets (Maciej, 21 Dec 2026); Save as… and Delete stay in Edit. On a phone the name is in
// the same place in both modes, so in Edit it has them too (the desktop's Preset menu is hidden there).
export function nameUi() {
  const nm = chartName(),
    items = pview() === 'practice' ? presetItems() : presetActions();
  menu($('pppick'), {
    items,
    value: items.some(x => String(x[0]) === String(st.psel)) ? st.psel : null,
    text: nm.name,
    label: L('preset'),
    tip: nm.name + '. ' + (nm.mod ? L('t_pmod') : L('t_preset')),
    mark: nm.mod ? { icon: 'asterisk', label: L('pr_mod') } : null,
    always: true, // the same preset again brings it back as saved
    onSelect: v => pickPreset(v),
  });
}
// Called by progUi() on every ui(): the switch, then Practice or the editor, and the strip (not on every beat).
export function practiceUi() {
  if (!st.chips.length) st.pview = 'edit'; // an empty chart opens in Edit, and stays there once chords come
  const pr = pview() === 'practice',
    pb = $('pmprac'),
    eb = $('pmedit'),
    back = $('prac').hidden;
  $('stripwrap').classList.toggle('practice', pr);
  $('prac').hidden = !pr;
  arrange();
  pb.setAttribute('aria-pressed', String(pr));
  eb.setAttribute('aria-pressed', String(!pr));
  // an empty chart cannot be practised: the button says why (it stays focusable, so its tooltip can be read)
  if (rt.PROG) pb.removeAttribute('aria-disabled');
  else pb.setAttribute('aria-disabled', 'true');
  pb.dataset.tip = rt.PROG ? L('t_pmprac') : L('pp_nochips');
  eb.dataset.tip = L('t_pmedit');
  pb.dataset.w = L('pp_practice');
  eb.dataset.w = L('pm_edit');
  $('ppfollow').dataset.tip = L('pp_follow');
  $('pprow').setAttribute('aria-description', L('pp_hint'));
  if (!pr) TL = null;
  if (!pr && !compact()) return;
  nameUi();
  if (!pr) return;
  TL = timeline(rt.PROG, st.bpb);
  transposeMenu($('ppkey'));
  const had = document.activeElement && document.activeElement.closest && document.activeElement.closest('#pprow'),
    n = TL.events.length;
  $('pprow').innerHTML = TL.events
    .map(e => {
      const label = cellLabel(e, n);
      const dur =
        Math.abs(e.beats - st.bpb) > 1e-9
          ? `<small><span class="du-l">${esc(beatsText(e.beats))}</span><span class="du-s">${+e.beats.toFixed(2)}♩</span></small>`
          : '';
      return `<button type="button" class="pc${e.beat === 1 ? ' bs' : ''}" data-k="${e.k}" style="--g:${+e.beats.toFixed(3)}" tabindex="-1" aria-pressed="false" aria-label="${esc(label)}"><span class="pc-top"><span class="pc-at">${e.beat === 1 ? e.bar : e.bar + '.' + e.beat}</span><span class="pc-rn">${esc(e.rn)}</span></span><span class="pc-sym">${esc(e.sym)}${dur}</span><span class="pc-pr"></span></button>`;
    })
    .join('');
  // a phone: another control leaves the strip where the player browsed it; a new chart, or coming back to it, does not
  const key = JSON.stringify([st.chips, st.t, st.csc, st.bpb]);
  if (!compact() || back || key !== drawn) shownK = null;
  drawn = key;
  markPractice();
  chartUi();
  if (had) {
    const c = cell(+had.dataset.k) || cell(rt.progSel);
    if (c) c.focus({ preventScroll: true });
  }
}
// The chord playing (or selected, stopped) and the next one; called when either changes, not on every frame.
// The next chord is shown as the neck shows it (st.pnext: all along, else on the current chord's last beat), never
// after the last chord without loop; during the count-in the chord Play starts on is always shown.
export function markPractice() {
  if (!TL || $('prac').hidden) return;
  const P = rt.P,
    n = TL.events.length,
    cur = P ? P.idx : Math.min(rt.progSel, n - 1),
    nk =
      P && cur < 0
        ? P.first
        : cur >= 0 && (st.pnext || (P && P.last))
          ? (tlNext(TL, cur, st.ploop) || { k: -1 }).k
          : -1,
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
  phoneMark(TL, cur);
  $('ppfollow').setAttribute('aria-pressed', String(follow));
  $('ppfollow').hidden = !P; // only while playing
  // keep the chord in view when it changes (playing: only while following)
  // on a phone the loop's return to the start is a jump, not a ride back across the chart; so is coming from Edit
  if (focusK !== shownK && (!P || follow))
    reveal(focusK, nk, compact() && (shownK == null || (!!P && focusK < shownK)));
  shownK = focusK;
  if (!P) setPos(idleText());
  edges();
}
function setPos(t) {
  const el = $('pppos');
  if (el.textContent !== t) {
    el.textContent = t;
    el.title = t;
  }
}
// Stopped: where Play starts (first, when it is not the first chord), else the chart's length and meter.
function idleText() {
  const e = TL.events[Math.min(rt.progSel, TL.events.length - 1)];
  if (rt.progSel > 0 && e) return e.beat === 1 ? L('pp_from', { a: e.bar }) : L('pp_from_b', { a: e.bar, b: e.beat });
  if (compact()) return ''; // the length and the meter are on the button beside it
  const m = L('bpb_chip', { n: st.bpb });
  return TL.bars === 1 ? L('pp_len1', { m }) : L('pp_len', { n: TL.bars, m });
}
// Every frame while the progression plays (progShow): pos, the position in beats heard now; in the count-in pos is
// null and cnt its beat {a, b}. Only text and the progress bar change here.
export function practiceTick(pos, cnt) {
  if (!TL || $('prac').hidden) return;
  if (pos == null) {
    setPos(L('pp_count', cnt));
    return;
  }
  const a = tlAt(TL, pos);
  if (!a) return;
  phoneTick(a);
  setPos(L(!compact() ? 'pp_play' : shortPos() ? 'pp_play_xs' : 'pp_play_s', { a: a.bar, b: a.bars, c: a.beat }));
  const c = cell(a.k);
  if (c) c.querySelector('.pc-pr').style.width = Math.round(a.inEvent * 100) + '%';
}
// Scrolls the strip (never the page) so chord k, and the next one nk when they fit together, are in view; only
// when needed. Smooth unless the user asked for reduced motion.
// Where the strip must scroll to show chord k (and its next one, nk), or null when it need not move.
function revealTo(k, nk) {
  const sc = $('ppscroll'),
    a = cell(k);
  if (!a || !sc.clientWidth) return null;
  const b = nk != null && nk >= 0 ? cell(nk) : null,
    l = a.offsetLeft,
    r = b && b.offsetLeft > l ? b.offsetLeft + b.offsetWidth : l + a.offsetWidth,
    w = sc.clientWidth,
    x = sc.scrollLeft;
  let to = x;
  const pad = compact() ? 28 : 8; // clear of the fade at the strip's end
  if (rt.P && compact()) {
    // a phone, playing: once this chord or the one written after it is not whole in view, this one goes near the
    // left edge, so the room is for what comes; the last chord stays at the right end, whatever the loop does next
    const c = cell(k + 1) || a;
    if (l < x || c.offsetLeft + c.offsetWidth > x + w) to = l - pad;
  } else if (r - l <= w - 16) {
    if (l < x + 8) to = l - pad;
    else if (r > x + w - 8) to = r - w + pad;
  } else if (l < x + 8 || l + a.offsetWidth > x + w - 8) to = l - pad;
  to = Math.max(0, Math.min(to, sc.scrollWidth - w));
  return Math.abs(to - x) < 1 ? null : to;
}
function reveal(k, nk, jump) {
  const to = revealTo(k, nk);
  if (to == null) return;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  $('ppscroll').scrollTo({ left: to, behavior: still || jump ? 'auto' : 'smooth' });
}
// The chord to keep in view now, and its next one: playing, the one heard (or the start in the count-in); stopped,
// the selected one.
function keepInView() {
  if (!TL) return;
  const P = rt.P;
  if (P && !follow) return;
  const k = P ? (P.idx >= 0 ? P.idx : P.first) : Math.min(rt.progSel, TL.events.length - 1),
    n = tlNext(TL, k, st.ploop);
  reveal(k, n ? n.k : -1);
}
// A fade at an end of the strip where more chords are out of view.
function edges() {
  const sc = $('ppscroll');
  sc.classList.toggle('fl', sc.scrollLeft > 1);
  sc.classList.toggle('fr', sc.scrollLeft + sc.clientWidth < sc.scrollWidth - 1);
}
// The strip's width changes (window resized, phone turned, back from Edit): the chord stays in view.
let lastW = 0;
new ResizeObserver(() => {
  const w = $('ppscroll').clientWidth;
  if (!TL || !w || w === lastW) return;
  lastW = w;
  edges();
  keepInView();
}).observe($('ppscroll'));
// The bar overview that replaced the strip closes (js/prog-phone.js): x, where the strip was; chosen, whether another
// chord was selected meanwhile. The strip shows that chord, or the one playing while it follows; else it stays where
// the player left it.
export function stripBack(x, chosen) {
  if (!TL) return;
  if (rt.P ? follow : chosen) {
    shownK = null;
    markPractice();
  } else $('ppscroll').scrollLeft = x;
  edges();
}
// Play starts following again.
export function practicePlay() {
  follow = true;
  shownK = null;
}
// Browsing the strip sideways by hand while playing stops following: a sideways wheel or trackpad swipe (or Shift
// and the wheel), a sideways touch drag, the scrollbar, the arrow keys, but only when the strip can move that way
// (dir: -1 towards the first chords, 1 towards the last): at an end, or when every chord fits, nothing moves, so
// following goes on. Vertical wheel or drags, taps and the strip's own scrolling leave it on.
function canMove(dir) {
  const sc = $('ppscroll');
  return dir < 0 ? sc.scrollLeft > 0.5 : dir > 0 && sc.scrollLeft + sc.clientWidth < sc.scrollWidth - 0.5;
}
function browsed(dir) {
  if (!rt.P || !follow || (dir && !canMove(dir))) return;
  follow = false;
  $('ppfollow').setAttribute('aria-pressed', 'false');
}
const sc = $('ppscroll');
sc.addEventListener(
  'wheel',
  e => {
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY || e.deltaX : 0;
    if (d) browsed(Math.sign(d));
  },
  { passive: true },
);
// A touch drag counts once the strip has really scrolled the way the finger pulls it (a vertical swipe, or a pull past
// an end, moves nothing).
let touch = null,
  bar = false;
const touchFrom = t => (touch = { x: t.clientX, y: t.clientY, s: sc.scrollLeft, dx: 0 });
function dragged() {
  if (!touch || Math.abs(touch.dx) <= 10) return;
  const dir = -Math.sign(touch.dx); // a finger moving right brings earlier chords in
  if ((sc.scrollLeft - touch.s) * dir <= 2) return;
  touch = null;
  browsed();
}
sc.addEventListener(
  'touchstart',
  e => {
    if (e.touches.length === 1) touchFrom(e.touches[0]);
    else touch = null;
  },
  { passive: true },
);
sc.addEventListener(
  'touchmove',
  e => {
    if (!touch || !e.touches.length) return;
    const t = e.touches[0],
      dx = t.clientX - touch.x;
    touch.dx = Math.abs(dx) > Math.abs(t.clientY - touch.y) ? dx : 0;
    dragged();
    // at that end it moves nothing: measure afresh, the finger may turn back
    if (touch && Math.abs(touch.dx) > 10 && !canMove(-Math.sign(dx))) touchFrom(t);
  },
  { passive: true },
);
// a quick flick may only scroll after the finger has left
for (const ev of ['touchend', 'touchcancel'])
  sc.addEventListener(
    ev,
    () => {
      const t = touch;
      setTimeout(() => {
        if (touch === t) touch = null;
      }, 200);
    },
    { passive: true },
  );
// the scrollbar: a press on the strip itself (not on a chord), then the strip scrolls
sc.addEventListener('pointerdown', e => (bar = e.target === sc && e.pointerType !== 'touch'));
addEventListener('pointerup', () => (bar = false));
addEventListener('pointercancel', () => (bar = false));
sc.addEventListener('scroll', () => {
  edges();
  dragged();
  if (bar) browsed();
});
$('ppfollow').onclick = () => {
  follow = !follow;
  $('ppfollow').setAttribute('aria-pressed', String(follow));
  if (follow) keepInView();
};
// A tap selects the chord (the neck shows it, and it sounds once) without opening the editor or starting playback.
// While the progression plays it changes nothing: not the sound, the cursor nor Follow.
$('pprow').addEventListener('click', e => {
  const c = e.target.closest('.pc');
  if (c && !rt.P) selectChord(+c.dataset.k, e.detail < 2);
});
// ← → Home End move between the chords; stopped, they select the chord and sound it, as a tap does (Maciej,
// 21 Dec 2026). The focus stays in the strip.
$('pprow').addEventListener('keydown', e => {
  const c = e.target.closest('.pc');
  if (!c || !TL || e.altKey || e.ctrlKey || e.metaKey) return;
  const n = TL.events.length,
    k = +c.dataset.k,
    to = { ArrowLeft: k - 1, ArrowRight: k + 1, Home: 0, End: n - 1 }[e.key];
  if (to == null) return;
  e.preventDefault();
  if (to < 0 || to >= n) return;
  // while playing, only a move that scrolls the strip stops following
  if (rt.P) {
    if (revealTo(to, null) != null) browsed();
  } else selectChord(to, true);
  cell(to).focus({ preventScroll: true });
  reveal(to, null);
});
// The switch: Practice and Edit, native buttons with aria-pressed. The current mode does nothing; only the
// presentation changes (saved), playback goes on, the focus stays on the button.
// On a phone the switch shows in Edit only: the focus goes to the control that leads back. Edit opens at the chord
// selected (or playing); Practice comes back to it too, following again.
export function setView(v) {
  if (pview() === v) return;
  st.pview = v;
  if (compact()) follow = true;
  save();
  ui();
  if (!compact()) return;
  // the switch stays under the finger: the page moves only when the chord to edit is out of view
  $(v === 'edit' ? 'pmedit' : 'pmprac').focus({ preventScroll: true });
  if (v !== 'edit') return;
  const k = rt.P ? (rt.P.idx >= 0 ? rt.P.idx : rt.P.first) : rt.progSel,
    c = document.querySelector(`#bars .chip[data-ci="${k}"]`),
    // the bar with Play covers the bottom of the window in portrait
    low = innerHeight - (document.documentElement.classList.contains('cmp-p') ? $('tbdock').offsetHeight : 0);
  if (!c) return;
  const r = c.getBoundingClientRect();
  if (r.bottom > low - 8 || r.top < 0) scrollBy({ top: Math.min(r.bottom - low + 8, r.top - 8), behavior: 'auto' });
}
$('pmedit').onclick = () => setView('edit');
$('pmprac').onclick = () => {
  if (pview() === 'practice') return;
  if (!rt.PROG) {
    $('perr').textContent = L('pp_nochips');
    return;
  }
  // a chart typed as text that does not read stays as typed, with its error, until it is fixed or undone
  const err = chartDraft();
  if (err) {
    openText(true);
    $('perr').textContent = L('pp_draft') + ' ' + err;
    return;
  }
  setView('practice');
};
