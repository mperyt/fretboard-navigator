// Neckster: the page. State and settings, the neck drawing, the controls, playback and tooltips.
// Uses the music model (music.js), the texts (strings.js) and sound (audio.js).
import {
  OPEN,
  TON,
  SC,
  FMAX,
  NN,
  pretty,
  prettyD,
  spell,
  tonicName,
  model,
  parseChord,
  parseChart,
  chipEvents,
  chartChips,
  chipsChart,
  chipChord,
  chipRN,
  chipQ,
  chipRoot,
  buildChord,
  QS,
  QPICK,
  BUILTIN,
  presetScale,
  presetChips,
  startOpts,
  runOctDn,
  runFreeDn,
  runPath,
  seqFor,
  setNoteNames,
  SNAME,
  cagedWindows,
  boxWin,
  boxIdx,
  boxNotes,
  boxAllowed,
  boxFit,
  guideTones,
  guideMoves,
  progVoicings,
  chordVoicings,
  tonesIn,
  arpNotes,
  voicingBoxes,
} from './music.js';
import { STR } from './strings.js';
import { musicXML } from './musicxml.js';
import { pluck, clickAt, backAt, startScheduler, setOnBlocked } from './audio.js';
import { icon } from './icons.js';
import { menu } from './ui-kit.js';
globalThis.__fn = {
  SC,
  cagedWindows,
  boxWin,
  boxNotes,
  boxAllowed,
  boxFit,
  guideTones,
  guideMoves,
  progVoicings,
  runOctDn,
  runFreeDn,
  spell,
  model,
  runPath,
  seqFor,
  startOpts,
  parseChord,
  parseChart,
  chipEvents,
  chartChips,
}; // for the browser tests
const CANON = chartChips('A | E | F#m | C#m | D | A | D | E', 4, 9, 'maj');
const DEF = {
  lang: 'en',
  nn: 'abc',
  t: 9,
  sc: 'maj',
  view: 'run',
  lab: 'n',
  start: 0,
  nps: 'auto',
  str: 4,
  cg: 0,
  mbox: false,
  rbox: false,
  dir: 'up',
  bpm: 72,
  chord: -1,
  rstyle: 'oct',
  b3: 'root',
  rdir: 'up',
  loop: false,
  chips: CANON,
  bpb: 4,
  pbpm: 90,
  pclick: true,
  pback: true,
  ptones: false, // Progression: only the chord's notes (true) or the scale with the chord tones ringed
  pvoice: 'all', // voicing of the chords: all (every chord tone), caged, triad
  pset: 0, // triad strings: 0 = strings 1-3, 1 = 2-4, 2 = 3-5, 3 = 4-6
  pguide: false, // guide tones (3rd and 7th) and how they move to the next chord
  pnext: true, // the next chord's tones during the whole chord (false: on its last beat only)
  pbox: false, // box overlay on in Progression
  ploop: true,
  pcount: true,
  pmode: 'chord',
  psel: 0,
  presets: [{ name: 'Christmas Canon (A major)', chips: CANON, bpb: 4, bpm: 90, t: 9, sc: 'maj' }],
};
let st = Object.assign({}, DEF);
try {
  const s = JSON.parse(localStorage.getItem('fretnav.v1') || 'null');
  if (s) st = Object.assign(st, s);
  delete st.add; // the Added notes switch is gone: older saved states may still hold add: false
  delete st.chain; // the run chain is gone (December 2026): saved chains are dropped
  delete st.setup; // the setup panel (only in a preview, December 2026) is gone
  // Typed chord charts became chips (Roman numerals, December 2026): the chart and every saved preset are
  // turned into chips in their own key; one that does not parse is dropped.
  if (typeof st.chart === 'string' && !Array.isArray(s.chips))
    st.chips = chartChips(st.chart, st.bpb, st.t, st.sc) || [];
  delete st.chart;
  st.presets = (st.presets || [])
    .map(p => {
      if (Array.isArray(p.chips)) return p;
      const chips = chartChips(p.chart, p.bpb, p.t, p.sc);
      if (!chips) return null;
      const q = Object.assign({}, p, { chips });
      delete q.chart;
      return q;
    })
    .filter(Boolean);
} catch (e) {}
if (!Array.isArray(st.chips)) st.chips = CANON;
if (st.pvoice === 'arp') st.pvoice = 'all'; // the Arpeggio voicing was removed (December 2026)
delete st.pos; // the old "Box from fret" slider, replaced by the CAGED shapes (st.cg)
if (st.view === 'pos') Object.assign(st, { view: 'map', mbox: true }); // the Box view became Neck map with the box on
const save = () => {
  try {
    localStorage.setItem('fretnav.v1', JSON.stringify(st));
  } catch (e) {}
};
const $ = id => document.getElementById(id);
const COL = { root: ['#e5484d', '#ffffff'], core: ['#f5b83d', '#3a2600'], add: ['#4f8ff7', '#ffffff'] };
const L = (k, v) => {
  const T = STR[st.lang] || STR.en;
  let x = T[k];
  if (x == null) x = STR.en[k];
  if (x == null) return k;
  if (v) x = x.replace(/\{(\w+)\}/g, (_, n) => (v[n] != null ? v[n] : ''));
  return x;
};
const H = k => L('h_' + k);
const errText = p => (p && p.err ? L(p.err, { t: p.tok }) : '');
const SOLS = ['mi', 'Si', 'Sol', 'Ré', 'La', 'Mi'];
const strLab = i => (NN === 'solf' ? SOLS[i] : SNAME[i]);
function applyStatic() {
  document.documentElement.lang = st.lang === 'fr' ? 'fr' : 'en';
  document.title = L('doctitle');
  document.querySelectorAll('[data-i]').forEach(el => {
    el.textContent = L(el.dataset.i);
  });
  document.querySelectorAll('[data-i-aria]').forEach(el => el.setAttribute('aria-label', L(el.dataset.iAria)));
  document.querySelectorAll('[data-i-ph]').forEach(el => {
    el.placeholder = L(el.dataset.iPh);
  });
  document.querySelectorAll('.tip').forEach(b => {
    const p = b.previousElementSibling;
    b.setAttribute('aria-label', L('about', { x: p ? p.textContent : '' }));
  });
}
const LUP = '#ff6b4a',
  LDN = '#5ec8ff',
  GUIDE = '#d58cff'; // guide tones (3rd and 7th) in Progression
const esc = x =>
  String(x).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// Progression strip: the chart as text and the Save as… form, shown under the strip's head (not saved)
let chartOpen = false,
  saveOpen = false;
let playing = false,
  R = null,
  cur = null,
  PROG = null,
  P = null,
  progSel = 0,
  edit = -1; // the chip open in the chip editor, or -1
function seg(id, items, curv, on) {
  const el = $(id);
  el.innerHTML = items
    .map(
      ([v, l, t, a]) =>
        `<button type="button" data-v="${v}" aria-pressed="${String(v) === String(curv)}"${t ? ` data-tip="${esc(t)}"` : ''}${a ? ` aria-label="${esc(a)}"` : ''}>${l}</button>`,
    )
    .join('');
  el.onclick = e => {
    const b = e.target.closest('button');
    if (b) on(b.dataset.v);
  };
}
// Language menu at the bottom left, before the footer note: a button with the current flag and code opens a list of languages.
// Each language: code, short text, own name, flag (SVG; `k` keeps the clip-path ids unique on the page).
const LANGS = [
  [
    'en',
    'EN',
    'English',
    k =>
      `<svg class="flag" viewBox="0 0 60 30" width="28" height="14" aria-hidden="true"><clipPath id="ukc${k}"><path d="M0,0v30h60V0z"/></clipPath><clipPath id="ukt${k}"><path d="M30,15h30v15zv15H0zH0V0zV0h30z"/></clipPath><g clip-path="url(#ukc${k})"><path d="M0,0v30h60V0z" fill="#012169"/><path d="M0,0L60,30M60,0L0,30" stroke="#fff" stroke-width="6"/><path d="M0,0L60,30M60,0L0,30" clip-path="url(#ukt${k})" stroke="#C8102E" stroke-width="4"/><path d="M30,0v30M0,15h60" stroke="#fff" stroke-width="10"/><path d="M30,0v30M0,15h60" stroke="#C8102E" stroke-width="6"/></g></svg>`,
  ],
  [
    'fr',
    'FR',
    'Français',
    () =>
      '<svg class="flag" viewBox="0 0 3 2" width="21" height="14" aria-hidden="true"><path d="M0,0h1v2H0z" fill="#002654"/><path d="M1,0h1v2H1z" fill="#fff"/><path d="M2,0h1v2H2z" fill="#CE1126"/></svg>',
  ],
];
const CHEV =
  '<svg class="chev" viewBox="0 0 10 6" width="10" height="6" aria-hidden="true"><path d="M1,1l4,4l4,-4" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>';
$('langmenu').innerHTML = LANGS.map(
  ([v, code, name, flag]) =>
    `<button type="button" role="menuitemradio" tabindex="-1" data-v="${v}" lang="${v}">${flag('m' + v)}<b>${code}</b><span class="mute">${name}</span></button>`,
).join('');
function langUi() {
  const cur = LANGS.find(x => x[0] === st.lang) || LANGS[0];
  $('langbtn').innerHTML = `${cur[3]('b')}<span>${cur[1]}</span>${CHEV}`;
  $('langbtn').setAttribute('aria-label', L('langbtn', { x: cur[2] }));
  $('langmenu')
    .querySelectorAll('[role=menuitemradio]')
    .forEach(b => b.setAttribute('aria-checked', String(b.dataset.v === cur[0])));
}
{
  const btn = $('langbtn'),
    menu = $('langmenu'),
    items = () => [...menu.querySelectorAll('[role=menuitemradio]')],
    isOpen = () => !menu.hidden;
  const open = (at = 'cur') => {
    menu.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    const it = items();
    (at === 'last' ? it[it.length - 1] : it.find(b => b.getAttribute('aria-checked') === 'true') || it[0]).focus();
  };
  const close = (focus = true) => {
    if (!isOpen()) return;
    menu.hidden = true;
    btn.setAttribute('aria-expanded', 'false');
    if (focus) btn.focus();
  };
  btn.onclick = () => (isOpen() ? close() : open());
  btn.onkeydown = e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      open(e.key === 'ArrowUp' ? 'last' : 'cur');
    }
  };
  menu.onclick = e => {
    const b = e.target.closest('[role=menuitemradio]');
    if (!b) return;
    close();
    if (b.dataset.v !== st.lang) set({ lang: b.dataset.v });
  };
  menu.onkeydown = e => {
    const it = items(),
      i = it.indexOf(document.activeElement);
    const go = j => {
      e.preventDefault();
      it[(j + it.length) % it.length].focus();
    };
    if (e.key === 'ArrowDown') go(i + 1);
    else if (e.key === 'ArrowUp') go(i - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(it.length - 1);
    else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (e.key === 'Tab') close(false);
  };
  document.addEventListener('click', e => {
    if (isOpen() && !e.target.closest('#langwrap')) close(false);
  });
}
function set(p) {
  $('pnote').textContent = ''; // the preset notice lasts until the next change
  // A new tonic or scale keeps the box near the same frets: the shape whose window starts closest.
  if (('t' in p || 'sc' in p) && !('cg' in p)) {
    const lo = boxWin(st).lo,
      w = cagedWindows(p.t ?? st.t, p.sc ?? st.sc);
    let best = 0;
    w.forEach((x, i) => {
      if (Math.abs(x.lo - lo) < Math.abs(w[best].lo - lo)) best = i;
    });
    p = Object.assign({}, p, { cg: best });
  }
  Object.assign(st, p);
  save();
  picking = false;
  stop();
  if (P) progStop();
  ui();
}
function sndMsg(on) {
  const el = $('sndmsg');
  if (el) el.hidden = !on;
}
setOnBlocked(sndMsg);
const progEv = () => chipEvents(st.chips, st.t, st.sc, st.bpb);
// The chord chips above the neck, grouped in bars by where they start; + adds one at the end.
function renderStrip() {
  const p = progEv();
  $('perr').textContent = '';
  PROG = p.err ? null : p;
  if (edit >= st.chips.length) edit = -1;
  if (PROG && progSel >= PROG.events.length) progSel = 0;
  const by = [];
  if (PROG) PROG.events.forEach(e => (by[e.bar] = by[e.bar] || []).push(e));
  // A tap on a card selects the chord (the neck shows it); the pencil on the selected chip (or a double click on any
  // chip) opens the editor.
  const chip = e =>
    `<div class="chip${e.i === edit ? ' edit' : ''}${e.i === progSel ? ' sel' : ''}" data-ci="${e.i}" style="flex-grow:${e.beats}"><button type="button" class="card" data-ci="${e.i}" aria-label="${esc(L('chip_aria', { n: e.i + 1, rn: e.c.rn, c: e.c.sym, b: e.beats }))}" aria-pressed="${e.i === progSel}"><span class="cn">${esc(e.c.rn)}</span><span class="cs">${esc(e.c.sym)}<small>${esc(L('beats_n', { n: +e.beats.toFixed(2) }))}</small></span><span class="ct">${esc(e.c.notes.join(' '))}</span><span class="pr"></span></button><button type="button" class="cx" data-ci="${e.i}" aria-label="${esc(L('chip_del', { n: e.i + 1 }))}" data-tip="${esc(L('chip_del', { n: e.i + 1 }))}">${icon('close')}</button><button type="button" class="ced" data-ci="${e.i}" aria-label="${esc(L('chip_edit', { n: e.i + 1 }))}" data-tip="${esc(L('chip_edit', { n: e.i + 1 }))}" aria-expanded="${e.i === edit}" aria-controls="chipedit">${icon('edit')}</button></div>`;
  $('bars').innerHTML =
    by
      .map(g =>
        g
          ? `<div class="bar" style="grid-column:span ${Math.min(16, Math.max(4, Math.round(g.reduce((a, e) => a + e.beats, 0))))}">${g.map(chip).join('')}</div>`
          : '',
      )
      .join('') +
    `<button type="button" class="cadd" id="chipadd" aria-label="${esc(L('chip_add'))}" data-tip="${esc(L('chip_add'))}">${icon('add')}</button>`;
  if (!PROG) $('perr').textContent = L('e_nochips');
  chipEditor();
  markStrip();
}
// The editor of chip `edit`: degree, triad / seventh / chromatic (♭ ♮ ♯ and any quality), beats, move, remove.
function chipEditor() {
  const box = $('chipedit'),
    ch = st.chips[edit];
  box.hidden = !ch || !!P;
  if (box.hidden) return;
  const chrom = ch.a !== 0 || (ch.q !== 'tri' && ch.q !== '7th'),
    c = chipChord(ch, st.t, st.sc);
  $('cehead').textContent = L('chip_n', { n: edit + 1, m: st.chips.length }) + ': ' + c.rn + ' · ' + c.sym;
  seg(
    'cedeg',
    [0, 1, 2, 3, 4, 5, 6].map(d => [d, esc(chipRN(Object.assign({}, ch, { d }), st.sc))]),
    ch.d,
    v => chipSet({ d: +v }),
  );
  seg(
    'cekind',
    [
      ['tri', esc(L('ck_tri'))],
      ['7th', esc(L('ck_7th'))],
      ['chr', esc(L('ck_chr')), L('t_chr')],
    ],
    chrom ? 'chr' : ch.q,
    v => chipSet(v === 'chr' ? { q: chipQ(ch, st.sc) } : { q: v, a: 0 }),
  );
  $('cechr').hidden = !chrom;
  seg(
    'ceacc',
    [
      [-1, '♭', '', L('acc_flat')],
      [0, '♮', '', L('acc_nat')],
      [1, '♯', '', L('acc_sharp')],
    ],
    ch.a,
    v => chipSet({ a: +v, q: chipQ(ch, st.sc) }),
  );
  const root = chipRoot(ch, st.t, st.sc);
  menu($('ceq'), {
    items: QPICK.map(q => [q, buildChord(root, q, null).sym + '  ' + L('q_' + (q || 'maj'))]),
    value: chipQ(ch, st.sc),
    label: L('quality'),
    onSelect: v => chipSet({ q: v }),
  });
  const bs = [1, 2, 3, 4, 6, 8, 12, 16];
  if (!bs.includes(ch.b)) bs.push(ch.b);
  seg(
    'cebeats',
    bs.sort((x, y) => x - y).map(n => [n, String(+n.toFixed(2))]),
    ch.b,
    v => chipSet({ b: +v }),
  );
  $('celeft').disabled = edit === 0;
  $('ceright').disabled = edit === st.chips.length - 1;
}
// Change the open chip; the preset keeps its name in the menu until another is picked.
function chipSet(patch) {
  const chips = st.chips.slice();
  chips[edit] = Object.assign({}, chips[edit], patch);
  set({ chips });
}
function chipMove(from, to) {
  if (to < 0 || to >= st.chips.length || to === from) return;
  const chips = st.chips.slice(),
    [x] = chips.splice(from, 1);
  chips.splice(to, 0, x);
  if (edit === from) edit = to;
  progSel = to;
  set({ chips });
}
function markStrip() {
  const on = P ? P.idx : progSel;
  document.querySelectorAll('#bars .card').forEach(c => {
    const i = +c.dataset.ci;
    c.classList.toggle('on', i === on);
    if (i !== on || !P) c.querySelector('.pr').style.width = '0';
  });
  // no editing while the progression plays
  document.querySelectorAll('#bars .ced').forEach(b => (b.disabled = !!P));
}
// Progression: one scheduler event per beat; one bar of count-in (always clicked) if st.pcount, then the chart,
// looped if st.ploop. Backing: a strum (bass and soft chord) or, with st.pmode 'arp', the chord tones as an arpeggio
// in eighth notes (arpNotes).
function progPlay() {
  if (P) {
    progStop();
    return;
  }
  const p = progEv();
  if (p.err) {
    $('perr').textContent = L('e_nochips');
    return;
  }
  stop();
  PROG = p;
  chipEditor();
  P = { b: st.pcount ? -st.bpb : 0, idx: -1, last: false };
  P.sched = startScheduler({ lead: 0.12, step: progStep, show: progShow, done: progStop });
  if (!P.sched) {
    P = null;
    return;
  }
  syncPlay();
  markStrip();
}
function progStep(time) {
  const spb = 60 / st.pbpm,
    tot = PROG.total,
    b = P.b,
    pos = b < 0 ? -1 : b % tot;
  if (b >= tot && !st.ploop) return null;
  if (b < 0) clickAt(time, b === -st.bpb);
  else if (st.pclick) clickAt(time, pos % st.bpb === 0);
  if (st.pback && b >= 0)
    PROG.events.forEach(e => {
      if (e.start < pos || e.start >= pos + 1) return;
      const t0 = time + (e.start - pos) * spb;
      if (st.pmode === 'arp')
        arpNotes(e.c, Math.max(1, Math.round(e.beats * 2))).forEach((m, j) => pluck(m, t0 + (j * spb) / 2));
      else backAt(t0, e.c, e.beats * spb);
    });
  P.b++;
  return { dur: spb, mark: { b, spb } };
}
function progShow(mk, now, t) {
  if (mk.b < 0) {
    $('pstat').textContent = L('countin', { a: mk.b + st.bpb + 1, b: st.bpb });
    return;
  }
  const pos = (mk.b % PROG.total) + Math.min(0.999, (now - t) / mk.spb);
  const i = PROG.events.findIndex(e => pos >= e.start && pos < e.start + e.beats);
  if (i < 0) return;
  const e = PROG.events[i],
    last = e.start + e.beats - pos <= 1 && PROG.events.length > 1;
  $('pstat').textContent = L('barbeat', {
    a: Math.floor(pos / st.bpb) + 1,
    b: PROG.bars,
    c: Math.floor(pos % st.bpb) + 1,
  });
  if (i !== P.idx || last !== P.last) {
    P.idx = i;
    P.last = last;
    markStrip();
    draw();
  }
  const card = document.querySelector('#bars .card[data-ci="' + i + '"] .pr');
  if (card) card.style.width = Math.round(((pos - e.start) / e.beats) * 100) + '%';
}
function progStop() {
  if (P) {
    const q = P;
    P = null;
    q.sched.stop();
  }
  syncPlay();
  $('pstat').textContent = idleText();
  markStrip();
  chipEditor();
  draw();
}
const pitch = n => OPEN[n[0]] + n[1];
// The status line before Play: what will happen (count-in or not, loop or once).
const idleText = () => L('pstat_idle' + (st.pcount ? '' : '_nc') + (st.ploop ? '' : '_once'));
function stop() {
  if (R) {
    const r = R;
    R = null;
    r.sched.stop();
  }
  playing = false;
  cur = null;
  syncPlay();
}
// The toolbar's Play button: play_arrow, or stop while something plays in this view.
function syncPlay() {
  const b = $('play'),
    on = st.view === 'prog' ? !!P : playing,
    k = on ? 'stop' : 'play';
  if (b.dataset.state !== k) {
    b.innerHTML = icon(on ? 'stop' : 'play_arrow');
    b.dataset.state = k;
  }
  b.setAttribute('aria-label', L(k));
  b.dataset.tip = L('kt', { t: L(k), k: L('k_space') });
}
// Runs, one string and box: one scheduler event per eighth note at st.bpm.
function startSteps(steps) {
  // a loop restarts after the first note when the sequence ends on the note it started on
  const loopFrom = steps.length > 1 && pitch(steps[0].n) === pitch(steps[steps.length - 1].n) ? 1 : 0;
  R = { steps, loopFrom, i: 0, shown: -1 };
  R.sched = startScheduler({
    lead: 0.05,
    step: runStep,
    show: runShow,
    done: () => {
      stop();
      draw();
    },
  });
  if (!R.sched) {
    R = null;
    return;
  }
  playing = true;
  syncPlay();
}
function runStep(time) {
  if (R.i >= R.steps.length) {
    if (st.loop && R.steps.length > 1) R.i = R.loopFrom;
    else return null;
  }
  const x = R.steps[R.i++];
  pluck(pitch(x.n), time);
  return { dur: 30 / st.bpm, mark: x };
}
function runShow(x, now, t) {
  if (t === R.shown) return;
  R.shown = t;
  cur = x.n;
  draw();
}
function play() {
  if (playing) {
    stop();
    draw();
    return;
  }
  const q = seqFor(st, model(st));
  if (!q.length) return;
  startSteps(q.map(n => ({ n })));
}
// The toolbar's Export button: the notes Play plays, as a MusicXML file with tab (Guitar Pro, MuseScore, TuxGuitar).
function exportName() {
  const parts = [pretty(spell(st.t, st.sc)[0]) + ' ' + L('scl_' + st.sc), L('v_' + st.view)];
  if (st.view === 'run') parts.push(L(st.rdir));
  else {
    if (st.view === 'one') parts.push(L('string') + ' ' + (st.str + 1));
    else {
      const cw = boxWin(st);
      if (cw) parts.push(L('cgshort', { s: L('cg_' + cw.shape), a: cw.lo, b: cw.hi }));
    }
    parts.push(L(st.dir));
  }
  return parts.join(' · ');
}
function exportXML() {
  const m = model(st),
    q = seqFor(st, m);
  if (!q.length) return;
  const xml = musicXML(q, st, m, { title: exportName() }),
    slug = [spell(st.t, st.sc)[0].replace('#', 's'), st.sc, st.view, st.view === 'run' ? st.rdir : st.dir]
      .join('-')
      .toLowerCase(),
    a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([xml], { type: 'application/vnd.recordare.musicxml+xml' }));
  a.download = `neckster-${slug}.musicxml`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const boxOn = S => (S.view === 'map' && S.mbox) || (S.view === 'run' && S.rbox) || (S.view === 'prog' && S.pbox);
// The Box switch of the current view.
const boxSw = () => (st.view === 'run' ? st.rbox : st.view === 'prog' ? st.pbox : st.mbox);
function draw() {
  drawNeck(st);
}
// Draws the neck for the state passed in, which hides the app state of the same name.
// One colour per CAGED shape, for the box outlines and fills: C blue, A green, G amber, E orange, D violet.
const SHAPECOL = { C: '#4fb3ff', A: '#4cc38a', G: '#f5b83d', E: '#ff7a45', D: '#b48cff' };
// The boxes drawn in Progression with the box off (Triad): those of the key that hold a whole
// voicing of the current chord, lowest first.
function shownBoxes(st) {
  if (st.view !== 'prog' || st.pbox || st.pvoice !== 'triad') return [];
  const E = PROG && PROG.events.length ? PROG.events : [],
    ci = P ? P.idx : Math.min(progSel, E.length - 1),
    wins = cagedWindows(st.t, st.sc);
  return ci >= 0 && E[ci] ? voicingBoxes(E[ci].c, st, wins).map(k => wins[k]) : [];
}
// The CAGED forms of the current chord drawn in Progression (CAGED shapes, box on or off), lowest first.
function shownForms(st) {
  if (st.view !== 'prog' || st.pvoice !== 'caged') return [];
  const E = PROG && PROG.events.length ? PROG.events : [],
    ci = P ? P.idx : Math.min(progSel, E.length - 1);
  if (ci < 0 || !E[ci]) return [];
  const g = chordVoicings(E[ci].c, st, boxOn(st) ? boxWin(st) : null) || [];
  return g.slice().sort((a, b) => Math.min(...a.n.map(x => x[1])) - Math.min(...b.n.map(x => x[1])));
}
function drawNeck(st) {
  const m = model(st),
    NUT = 70,
    FW = 52,
    Y0 = 30,
    SP = 30;
  const fx = f => (f === 0 ? NUT - 24 : NUT + (f - 0.5) * FW),
    sy = s => Y0 + s * SP;
  let h = `<rect x="${NUT}" y="${Y0 - 16}" width="${FMAX * FW}" height="${5 * SP + 32}" rx="3" fill="#3a2217"/>`;
  // The box overlay: in Neck map it dims the notes outside the shape; in Diagonal run it only adds the outline.
  const BW = boxOn(st) ? boxWin(st) : null,
    inBox = new Set();
  // One outline around a shape's notes: on each string a band from its lowest to its highest note, half a fret
  // wider on each side (from in front of the nut when it holds an open string), as tall as the string spacing.
  const boxPts = w => {
    const N = boxNotes(st, m, w);
    if (w === BW) N.forEach(([s, f]) => inBox.add(s + '-' + f));
    return notePts(N);
  };
  // The same outline around any notes ([string, fret]); a string with no note between two that have one takes the
  // band of the string above it, so the outline stays in one piece.
  const notePts = N => {
    const B = [];
    N.forEach(([s, f]) => {
      const b = B[s] || (B[s] = [f, f]);
      b[0] = Math.min(b[0], f);
      b[1] = Math.max(b[1], f);
    });
    const hasB = B.map((b, s) => s).filter(s => B[s]);
    if (hasB.length) for (let s = hasB[0] + 1; s < hasB[hasB.length - 1]; s++) if (!B[s]) B[s] = B[s - 1].slice();
    const xl = s => (B[s][0] === 0 ? NUT - 46 : NUT + (B[s][0] - 1) * FW),
      xr = s => NUT + B[s][1] * FW,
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
  if (BW) {
    const pts = ptsStr(boxPts(BW));
    if (pts)
      h += `<polygon id="boxshape" points="${pts}" fill="${SHAPECOL[BW.shape]}" fill-opacity=".16" stroke="${SHAPECOL[BW.shape]}" stroke-width="2" stroke-linejoin="miter"/>`;
  }
  let boxAll = '';
  // Progression with the box off, Triad: the boxes of the key that hold a whole voicing of the current chord, so
  // each voicing is seen inside its box. CAGED forms: each form of the current chord shown (box on or off) outlined
  // on its own, so the forms are seen apart. Each outline has its CAGED letter's colour (SHAPECOL), as a light fill
  // under the frets and an outline drawn over the frets and strings, as its edges lie on the fret wires. Where two
  // outlines run along the same edge, the later one (drawn on top) is dashed with the earlier one's colour, so the
  // shared edge shows both colours in turn.
  const drawn = [];
  const outline = (Q, shape, cls) => {
    if (!Q.length) return;
    const pts = ptsStr(Q),
      col = SHAPECOL[shape],
      segs = Q.map((p, i) => [p, Q[(i + 1) % Q.length]]).filter(([a, b]) => a[0] !== b[0] || a[1] !== b[1]);
    h += `<polygon class="boxfill" points="${pts}" fill="${col}" fill-opacity=".14"/>`;
    boxAll += `<polygon class="${cls}" data-shape="${shape}" points="${pts}" fill="none" stroke="${col}" stroke-opacity=".95" stroke-width="2.5" stroke-linejoin="miter"/>`;
    drawn.forEach(o =>
      segs.forEach(([a, b]) =>
        o.segs.forEach(([c, d]) => {
          // both horizontal on one line, or both vertical on one line: draw the part they share
          const k =
            a[1] === b[1] && c[1] === d[1] && a[1] === c[1]
              ? 0
              : a[0] === b[0] && c[0] === d[0] && a[0] === c[0]
                ? 1
                : -1;
          if (k < 0) return;
          const lo = Math.max(Math.min(a[k], b[k]), Math.min(c[k], d[k])),
            hi = Math.min(Math.max(a[k], b[k]), Math.max(c[k], d[k]));
          if (hi - lo < 1) return;
          const q = a[1 - k],
            [x1, y1, x2, y2] = k ? [q, lo, q, hi] : [lo, q, hi, q];
          boxAll += `<line class="boxshare" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${o.col}" stroke-width="2.5" stroke-dasharray="6 6"/>`;
        }),
      ),
    );
    drawn.push({ segs, col });
  };
  shownBoxes(st).forEach(w => outline(boxPts(w), w.shape, 'boxall'));
  // a form's outline: a frame from its lowest to its highest fret, over the strings it is played on
  shownForms(st).forEach(g => {
    const f = g.n.map(x => x[1]),
      s = g.n.map(x => x[0]),
      lo = Math.min(...f),
      hi = Math.max(...f),
      N = [];
    for (let k = Math.min(...s); k <= Math.max(...s); k++) N.push([k, lo], [k, hi]);
    outline(notePts(N), g.shape, 'cform');
  });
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
  h += boxAll;
  const RP = st.view === 'run' ? runPath(st, m) : [],
    onP = new Set(RP.map(n => n[0] + '-' + n[1]));
  // Pick mode (Diagonal run): the roots that can start a run are bright and ringed; the rest is dimmed.
  const PK = picking && st.view === 'run' ? new Map(startOpts(st).map((o, i) => [o[0] + '-' + o[1], i])) : null;
  if (RP.length) {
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
    GT = null;
  if (pv) {
    ch = null;
    if (PROG && PROG.events.length) {
      const E = PROG.events,
        i = P ? P.idx : Math.min(progSel, E.length - 1),
        ni = (i + 1) % E.length;
      if (i >= 0) ch = E[i].c;
      // the next chord: during the count-in, then during the whole chord (st.pnext) or on its last beat only
      if ((P && P.idx < 0) || (i >= 0 && E.length > 1 && (st.pnext || (P && P.last)))) nx = E[ni].c;
      // where each chord is played: its voicing, or every chord tone (inside the box when it is on)
      const V = progVoicings(E, st, BW),
        at = (c, v) => v || (BW ? tonesIn(c, BW.lo, BW.hi) : tonesIn(c, 0, FMAX)),
        cp = ch ? at(ch, V[i]) : [],
        np = nx ? at(nx, V[ni]) : [];
      CP = new Set(cp.map(key));
      NP = new Set(np.map(key));
      if (st.pguide && ch) {
        GT = new Set(guideTones(ch).map(x => x.pc));
        // how the guide tones move to the next chord: a line from each to where it goes, whether or not the next
        // chord is shown. With every chord tone shown, to the same or an adjacent string; with the box on, the
        // target may be one fret outside the box.
        if (E.length > 1 && i >= 0) {
          const gn = E[ni].c,
            to = V[ni] || (BW ? tonesIn(gn, BW.lo - 1, BW.hi + 1) : tonesIn(gn, 0, FMAX));
          guideMoves(ch, gn, cp, to, !V[i]).forEach(
            ([s1, f1, s2, f2]) =>
              (h += `<line class="gmove" x1="${fx(f1)}" y1="${sy(s1)}" x2="${fx(f2)}" y2="${sy(s2)}" stroke="${GUIDE}" stroke-width="4" stroke-linecap="round"/>`),
          );
        }
      }
    }
  }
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
      if (pv && st.ptones && ch && !inC) continue; // chord tones only
      if (!d && !(pv && inC)) continue;
      let op = 1;
      if (st.view === 'run' && !inP) op = 0.22;
      if (st.view === 'one' && s !== st.str) op = 0.22;
      if (BW && st.view === 'map' && !inBox.has(k)) op = 0.22;
      if (pv && ch && !inC) op = 0.4;
      if (BW && pv && !inC && !inBox.has(k)) op = 0.22;
      const pk = PK ? PK.get(k) : undefined;
      if (PK) op = pk != null ? 1 : 0.22;
      const c = d ? COL[d.role] : ['#8f8880', '#ffffff'];
      const lab = d ? (st.lab === 'n' ? pretty(d.name) : prettyD(d.dn)) : ch.nm[pc] || '';
      h += `<g data-s="${s}" data-f="${f}"${pk != null ? ` data-pick="${pk}"` : ''} style="cursor:${PK && pk == null ? 'default' : 'pointer'}" opacity="${op}">`;
      if (pk != null)
        h += `<circle class="pickring" cx="${fx(f)}" cy="${sy(s)}" r="17.5" fill="none" stroke="#ffffff" stroke-width="2.5"/>`;
      if (inC) {
        const g = !!(GT && GT.has(pc));
        // in front of the nut the ring is on the page, not on the neck: drawn in the ink colour
        h += ring(
          s,
          f,
          g ? 4 : pv && pc === ch.root ? 4.5 : 2.5,
          false,
          g ? GUIDE : f === 0 ? 'var(--ink)' : '#ffffff',
        );
      }
      h += `<circle cx="${fx(f)}" cy="${sy(s)}" r="13" fill="${c[0]}"/><text x="${fx(f)}" y="${sy(s) + 4.5}" font-size="${lab.length >= 4 ? 10 : lab.length === 3 ? 11.5 : 13}" font-weight="600" text-anchor="middle" fill="${c[1]}" style="pointer-events:none">${lab}</text></g>`;
    }
  if (cur) h += `<circle cx="${fx(cur[1])}" cy="${sy(cur[0])}" r="18" fill="none" stroke="#ffffff" stroke-width="3"/>`;
  $('neck').innerHTML = h;
}
// The toolbar above the neck: each control shows only in the views named in its data-for; data-mapbox controls
// (Neck map playback) need the box on in Neck map, data-boxon ones (shape navigation) need the box on. A group
// with nothing shown is hidden, so the dividers stay between visible groups only. data-free controls (notes per
// string) show only with the Free run style, data-oct ones (notes on each root's string) only with the Octave
// diagonal style in a pentatonic scale, the only runs they change.
function toolbar(bon) {
  const tb = $('tbar');
  tb.querySelectorAll('[data-for]').forEach(el => {
    el.hidden =
      !el.dataset.for.split(' ').includes(st.view) ||
      ('mapbox' in el.dataset && st.view === 'map' && !st.mbox) ||
      ('boxon' in el.dataset && !bon) ||
      ('free' in el.dataset && st.rstyle !== 'free') ||
      ('oct' in el.dataset && (st.rstyle !== 'oct' || model(st).s.idx.length === 7)) ||
      ('triad' in el.dataset && st.pvoice !== 'triad');
  });
  tb.querySelectorAll('.tb-g').forEach(g => (g.hidden = ![...g.querySelectorAll('[data-for]')].some(el => !el.hidden)));
  const tog = (id, on, k, key, tip) => {
    const b = $(id);
    b.setAttribute('aria-pressed', String(!!on));
    b.setAttribute('aria-label', L(k));
    b.dataset.tip = key ? L('kt', { t: L(k), k: key }) : L(tip);
  };
  tog('loop', st.view === 'prog' ? st.ploop : st.loop, 'loop', 'L');
  tog('ptones', st.ptones, 'ptones', 'T');
  tog('pguide', st.pguide, 'pguide', 'G');
  tog('pnext', st.pnext, 'pnext', 'N');
  ['ptones', 'pguide', 'pnext'].forEach(id => ($(id).dataset.tip += '. ' + L('t_' + id)));
  tog('pick', picking, 'pick', 'S');
  $('export').setAttribute('aria-label', L('export'));
  $('export').dataset.tip = L('kt', { t: L('export'), k: 'E' });
  tog('pclick', st.pclick, 'click', '', 't_click');
  tog('pcount', st.pcount, 'count', '', 't_count');
  tog('pback', st.pback, 'backing', '', 't_back');
  // Play mode of the backing, right after the Backing button: strummed chords or arpeggios. It changes without
  // stopping playback, like Click and Backing.
  menu($('pmode'), {
    items: [
      ['chord', L('pm_chord')],
      ['arp', L('pm_arp')],
    ],
    value: st.pmode,
    label: L('pmode'),
    tip: L('t_pmode'),
    chip: true,
    onSelect: v => {
      st.pmode = v;
      save();
      toolbar(boxSw());
    },
  });
  $('bpmwrap').dataset.tip = L('kt', { t: L('t_tempo8'), k: '↑ ↓' });
  $('pbpmwrap').dataset.tip = L('kt', { t: L('t_ptempo'), k: '↑ ↓' });
  $('keysbtn').setAttribute('aria-label', L('keys_h'));
  $('keysbtn').dataset.tip = L('kt', { t: L('keys_h'), k: '?' });
  const kbd = k => `<kbd>${esc(k)}</kbd>`;
  $('keystab').innerHTML = [
    [kbd(L('k_space')), 'ks_play'],
    [kbd('←') + ' ' + kbd('→'), 'ks_shape'],
    [kbd('↑') + ' ' + kbd('↓'), 'ks_tempo'],
    [kbd('B'), 'ks_box'],
    [kbd('L'), 'ks_loop'],
    [kbd('D'), 'ks_deg'],
    [kbd('1') + ' … ' + kbd('6'), 'ks_str'],
    [kbd('S'), 'ks_pick'],
    [kbd('T'), 'ks_tones'],
    [kbd('G'), 'ks_guide'],
    [kbd('N'), 'ks_next'],
    [kbd('E'), 'ks_export'],
    [kbd('?'), 'ks_help'],
    [kbd('Esc'), 'ks_esc'],
  ]
    .map(([k, t]) => `<tr><th>${k}</th><td>${esc(L(t))}</td></tr>`)
    .join('');
}
function ui() {
  setNoteNames(st.nn);
  const m = model(st),
    seven = m.s.idx.length === 7;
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
  langUi();
  // Beats per bar (the meter), a chip in the strip's head, apart from each chord's own beats
  menu($('pbpb'), {
    items: [2, 3, 4, 6].map(n => [n, L('bpb_item', { n })]),
    value: st.bpb,
    text: L('bpb_chip', { n: st.bpb }),
    label: L('bpb'),
    chip: true,
    tip: L('t_bpb'),
    onSelect: v => set({ bpb: +v }),
  });
  // Edit as text: shows the chart as text under the strip's head (a copy-paste backup of the chips)
  const cb = $('pchartbtn');
  cb.setAttribute('aria-expanded', String(chartOpen));
  cb.setAttribute('aria-label', L('chart_btn'));
  cb.dataset.tip = L('t_chartbtn');
  $('chartbox').hidden = !chartOpen;
  $('psavebox').hidden = !saveOpen;
  if (document.activeElement !== $('chart')) $('chart').value = chipsChart(st.chips, st.t, st.sc, st.bpb);
  $('pbpm').value = st.pbpm;
  $('pbpmv').textContent = st.pbpm;
  // Presets: the built-in progressions, then the saved ones, then the actions Save as… and Delete (a saved one).
  // psel: 'b:<id>' or the index of a saved one.
  const pitems = BUILTIN.map(b => ['b:' + b.id, L('pr_' + b.id)]).concat(st.presets.map((p, i) => [i, p.name]));
  const known = pitems.some(x => String(x[0]) === String(st.psel)),
    mine = st.presets[st.psel];
  pitems.push(['save', L('pr_save'), true]);
  if (mine) pitems.push(['del', L('pr_del', { n: mine.name })]);
  menu($('preset'), {
    items: pitems,
    value: known ? st.psel : null,
    text: known ? undefined : L('preset'),
    label: L('preset'),
    chip: true,
    tip: L('t_preset'),
    always: true, // picking the same preset again brings it back as saved
    onSelect: v => pickPreset(v),
  });
  // Transpose: move the tonic (the chips follow it) by -5 to +6 semitones.
  menu($('ptrans'), {
    items: [-5, -4, -3, -2, -1, 1, 2, 3, 4, 5, 6].map(k => [
      k,
      L('tr_item', { k: (k > 0 ? '+' : '−') + Math.abs(k), n: pretty(tonicName((st.t + k + 12) % 12, st.sc)) }),
    ]),
    value: null,
    text: L('transpose'),
    label: L('transpose'),
    chip: true,
    tip: L('t_transpose'),
    onSelect: k => set({ t: (st.t + +k + 12) % 12, start: 0, chord: -1 }),
  });
  $('stripwrap').style.display = st.view === 'prog' ? '' : 'none';
  renderStrip();
  const deg = $('degsw');
  deg.setAttribute('aria-checked', String(st.lab === 'd'));
  deg.dataset.tip = L('kt', { t: L('t_lab_d'), k: 'D' });
  deg.onclick = () => set({ lab: st.lab === 'd' ? 'n' : 'd' });
  // Notes per string (Free style): a chip in the toolbar that opens a menu
  menu($('nps'), {
    items: [
      ['auto', L('nps_auto')],
      ['3', L('nps_n', { n: 3 })],
      ['4', L('nps_n', { n: 4 })],
    ],
    value: st.nps,
    text: L('nps_chip', { n: st.nps === 'auto' ? L('auto') : st.nps }),
    short: st.nps === 'auto' ? L('auto') : st.nps,
    label: L('nps'),
    tip: L('t_nps'),
    chip: true,
    onSelect: v => set({ nps: v }),
  });
  // Notes on each root's string (Octave diagonal, pentatonics): a chip in the toolbar that opens a menu
  const ex = a => a.map(pretty).join(' '),
    dn = st.rdir === 'down',
    b3tip = {
      root: dn ? L('t_b3_root_dn', { a: ex(['A', 'G', 'E']), b: ex(['D', 'C']) }) : L('t_b3_root_up'),
      next: dn ? L('t_b3_next_dn', { a: ex(['A', 'G']), b: ex(['E', 'D', 'C']) }) : L('t_b3_next_up'),
    },
    b3k = (st.b3 === 'next' ? 'next' : 'root') + (dn ? '_dn' : '_up');
  menu($('b3'), {
    items: [
      ['root', L(dn ? 'b3_root_dn' : 'b3_root_up')],
      ['next', L(dn ? 'b3_next_dn' : 'b3_next_up')],
    ],
    value: st.b3,
    text: L('b3c_' + b3k),
    label: L(dn ? 'b3dn' : 'b3up'),
    tip: L(dn ? 't_b3_dn' : 't_b3_up') + ' ' + b3tip[st.b3 === 'next' ? 'next' : 'root'],
    chip: true,
    onSelect: v => set({ b3: v }),
  });
  // Progression: how the chords show on the neck. These change the drawing only, so playback goes on (look()).
  menu($('pvoice'), {
    items: ['all', 'caged', 'triad'].map(v => [v, L('pv_' + v)]),
    value: st.pvoice,
    label: L('pvoice'),
    tip: L('t_pvoice'),
    chip: true,
    onSelect: v => look({ pvoice: v }),
  });
  menu($('pset'), {
    items: [0, 1, 2, 3].map(v => [v, L('pset_n', { a: v + 1, b: v + 3 })]),
    value: st.pset,
    short: `${st.pset + 1}–${st.pset + 3}`,
    label: L('pset'),
    tip: L('t_pset'),
    chip: true,
    onSelect: v => look({ pset: +v }),
  });
  seg(
    'rdir',
    [
      ['up', icon('arrow_upward'), L('t_up'), L('up')],
      ['down', icon('arrow_downward'), L('t_down'), L('down')],
    ],
    st.rdir,
    v => {
      if (v === st.rdir) return;
      const r = runPath(st, model(st)),
        e = r[r.length - 1];
      let start = 0;
      if (e) {
        const so = startOpts(Object.assign({}, st, { rdir: v })),
          pe = OPEN[e[0]] + e[1];
        let i = so.findIndex(o => o[0] === e[0] && o[1] === e[1]);
        if (i < 0) i = so.findIndex(o => OPEN[o[0]] + o[1] === pe);
        if (i < 0) {
          let bd = 1e9;
          so.forEach((o, j) => {
            const d = Math.abs(OPEN[o[0]] + o[1] - pe);
            if (d < bd) {
              bd = d;
              i = j;
            }
          });
        }
        start = Math.max(0, i);
      }
      set({ rdir: v, start });
    },
  );
  // Run style: two toggle buttons, each followed by the menu of its option (the root-string chip after Octave
  // diagonal, the notes-per-string chip after Free); the buttons stay in the page so the menus keep their DOM.
  const rst = {
    oct: [L('oct'), st.rdir === 'down' ? H('octdn') : H('oct')],
    free: [L('free'), st.rdir === 'down' ? H('freedn') : H('run')],
  };
  $('rstyle')
    .querySelectorAll(':scope > button[data-v]')
    .forEach(b => {
      const [n, t] = rst[b.dataset.v];
      b.setAttribute('aria-pressed', String(st.rstyle === b.dataset.v));
      b.setAttribute('aria-label', n);
      b.dataset.tip = n + '. ' + t;
    });
  seg(
    'str',
    [5, 4, 3, 2, 1, 0].map(s => {
      const t = L('t_str', { n: s + 1, s: strLab(s) });
      return [s, String(s + 1), L('kt', { t, k: s + 1 }), t];
    }),
    st.str,
    v => set({ str: +v }),
  );
  seg(
    'dir',
    [
      ['up', icon('arrow_upward'), L('up'), L('up')],
      ['down', icon('arrow_downward'), L('down'), L('down')],
      ['both', icon('swap_vert'), L('both'), L('both')],
    ],
    st.dir,
    v => set({ dir: v }),
  );
  if (st.start >= startOpts(st).length) st.start = 0;
  // The box overlay: one switch per view (st.mbox, st.rbox), one shape for both (st.cg). In Diagonal run only the
  // shapes that overlap the run are allowed: when the run changes, the shape moves to the nearest allowed one.
  const bon = boxSw(),
    bsw = $('boxsw');
  if (st.view === 'run' && st.rbox) st.cg = boxFit(st, m);
  bsw.setAttribute('aria-pressed', String(!!bon));
  bsw.setAttribute('aria-label', L('box'));
  bsw.dataset.tip =
    L('kt', { t: L('box'), k: 'B' }) +
    '. ' +
    L(st.view === 'run' ? 't_box_run' : st.view === 'prog' ? 't_box_prog' : 't_box_map');
  bsw.onclick = () => {
    if (st.view === 'prog') return set({ pbox: !st.pbox });
    if (st.view !== 'run') return set({ mbox: !st.mbox });
    if (st.rbox) return set({ rbox: false });
    // turning the box on in Diagonal run: the allowed shape nearest the nut for an up run, nearest the bridge going down
    const ok = boxAllowed(st, model(st));
    set({ rbox: true, cg: st.rdir === 'down' ? ok[ok.length - 1] : ok[0] });
  };
  const cw = boxWin(st),
    ci = boxIdx(st),
    ok = boxAllowed(st, m);
  $('cgname').textContent = L('cgname', { s: L('cg_' + cw.shape), p: cw.pat });
  $('cgfrets').textContent = L('cgfrets', { a: cw.lo, b: cw.hi });
  $('cgshort').textContent = L('cgshort', { s: L('cg_' + cw.shape), a: cw.lo, b: cw.hi });
  $('cglab').dataset.tip = L(st.view === 'run' ? 't_cg_run' : 't_cg');
  $('cgprev').setAttribute('aria-label', L('cgprev'));
  $('cgprev').dataset.tip = L('kt', { t: L('cgprev'), k: '←' });
  $('cgnext').setAttribute('aria-label', L('cgnext'));
  $('cgnext').dataset.tip = L('kt', { t: L('cgnext'), k: '→' });
  $('cgprev').disabled = !ok.some(j => j < ci);
  $('cgnext').disabled = !ok.some(j => j > ci);
  $('bpm').value = st.bpm;
  $('bpmv').textContent = st.bpm;
  toolbar(bon);
  applyStatic();
  if (!P) $('pstat').textContent = idleText();
  syncPlay();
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
  const leg = [
    ['root', L('root')],
    ['core', seven ? L('core') : L('scalenotes')],
  ];
  if (seven) leg.push(['add', L('added_leg')]);
  let lh = leg
    .map(([r, l]) => `<span><span class="dot" style="background:${COL[r][0]}"></span>${esc(l)}</span>`)
    .join('');
  if (st.view === 'run' && picking) lh = `<span class="pickmsg" role="status">${esc(L('pickmsg'))}</span>`;
  else if (st.view === 'run')
    lh += `<span><span class="lsw" style="background:${st.rdir === 'down' ? LDN : LUP}"></span>${esc(L(st.rdir === 'down' ? 'goingdown' : 'goingup'))}</span><span>${esc(L('dashed'))}</span>`;
  if (st.view === 'prog')
    lh += `<span><span class="dot ring"></span>${esc(L('curchord'))}</span>${st.pguide ? `<span><span class="dot ring guide"></span>${esc(L('guidetones'))}</span>` : ''}<span><span class="dot ring next"></span>${esc(L('nextchord'))}</span><span><span class="dot grey"></span>${esc(L('outscale'))}</span>${[
      ...new Set(shownBoxes(st).map(w => w.shape)),
    ]
      .map(
        k =>
          `<span><span class="lbox" style="border-color:${SHAPECOL[k]};background:${SHAPECOL[k]}24"></span>${esc(L('cgshape', { s: L('cg_' + k) }))}</span>`,
      )
      .join('')}${'CAGED'
      .split('')
      .filter(k => shownForms(st).some(g => g.shape === k))
      .map(
        k =>
          `<span><span class="lbox" style="border-color:${SHAPECOL[k]};background:${SHAPECOL[k]}24"></span>${esc(L('cgform', { s: L('cg_' + k) }))}</span>`,
      )
      .join('')}`;
  else if (st.chord >= 0) lh += `<span><span class="dot ring"></span>${esc(L('chordtone'))}</span>`;
  // with the box on: the key's box shown, in its colour, so it is told apart from a chord's form
  if (boxOn(st) && !(st.view === 'run' && picking)) {
    const k = boxWin(st).shape;
    lh += `<span class="legbox"><span class="lbox" style="border-color:${SHAPECOL[k]};background:${SHAPECOL[k]}24"></span>${esc(L('cgshape', { s: L('cg_' + k) }))}</span>`;
  }
  $('legend').innerHTML = lh;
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
  $('chordnotes').textContent =
    st.chord >= 0 ? m.chords[st.chord].name + ': ' + m.chords[st.chord].notes.join('  ') : '';
  draw();
}
// Pick mode: the pin button (S) highlights the roots that can start the run; a click on one sets the start.
// Esc or the pin button cancels. Any other change (set()) ends it too.
let picking = false;
function setPick(on) {
  if (on === picking) return;
  if (on) {
    stop();
  }
  picking = on;
  ui();
}
$('pick').onclick = () => setPick(!picking);
$('rstyle').onclick = e => {
  const b = e.target.closest('button[data-v]');
  if (b && b.parentElement === $('rstyle') && b.dataset.v !== st.rstyle) set({ rstyle: b.dataset.v });
};
// On a narrow screen the neck scrolls sideways: bring the new shape into view.
function showBox() {
  const el = $('boxshape'),
    wrap = document.querySelector('.neckwrap');
  if (!el || wrap.scrollWidth <= wrap.clientWidth) return;
  const r = el.getBoundingClientRect(),
    w = wrap.getBoundingClientRect();
  if (r.left < w.left || r.right > w.right)
    wrap.scrollBy({ left: r.left + r.width / 2 - (w.left + w.width / 2), behavior: 'smooth' });
}
// ◀ ▶ go to the previous or next allowed shape.
$('cgprev').onclick = () => {
  const i = boxIdx(st),
    ok = boxAllowed(st, model(st)).filter(j => j < i);
  if (!ok.length) return;
  set({ cg: ok[ok.length - 1] });
  showBox();
};
$('cgnext').onclick = () => {
  const i = boxIdx(st),
    ok = boxAllowed(st, model(st)).find(j => j > i);
  if (ok == null) return;
  set({ cg: ok });
  showBox();
};
$('bpm').oninput = e => {
  st.bpm = +e.target.value;
  $('bpmv').textContent = st.bpm;
  save();
};
$('play').onclick = () => (st.view === 'prog' ? progPlay() : play());
// Loop, Click and Backing change the setting without stopping what plays.
$('loop').onclick = () => {
  if (st.view === 'prog') st.ploop = !st.ploop;
  else st.loop = !st.loop;
  save();
  if (!P) $('pstat').textContent = idleText();
  toolbar(boxSw());
};
{
  const box = $('tipbox');
  let tipEl = null;
  const show = el => {
    const t = el.dataset.tip;
    if (!t) return;
    tipEl = el;
    box.textContent = t;
    box.style.display = 'block';
    const r = el.getBoundingClientRect(),
      w = box.offsetWidth,
      h = box.offsetHeight;
    let x = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), innerWidth - w - 8),
      y = r.bottom + 8;
    if (y + h > innerHeight - 8) y = Math.max(8, r.top - h - 8);
    box.style.left = x + 'px';
    box.style.top = y + 'px';
    if (el.classList.contains('tip')) el.setAttribute('aria-expanded', 'true');
  };
  const hide = () => {
    box.style.display = 'none';
    if (tipEl && tipEl.classList.contains('tip')) tipEl.removeAttribute('aria-expanded');
    tipEl = null;
  };
  document.addEventListener('mouseover', e => {
    const el = e.target.closest('[data-tip]');
    if (el) {
      if (el !== tipEl) show(el);
    } else if (tipEl && document.activeElement !== tipEl) hide();
  });
  document.addEventListener('focusin', e => {
    const el = e.target.closest('.tip');
    if (el) show(el);
  });
  document.addEventListener('focusout', e => {
    if (e.target === tipEl) hide();
  });
  document.addEventListener('click', e => {
    const el = e.target.closest('.tip');
    if (el) {
      if (tipEl === el && box.style.display === 'block') hide();
      else show(el);
    } else if (tipEl && !e.target.closest('[data-tip]')) hide();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') hide();
  });
  window.addEventListener('scroll', hide, { passive: true });
}
// Typing a chart (letter chords) replaces the chips when it reads; an error leaves them as they are.
$('chart').oninput = e => {
  const p = parseChart(e.target.value, st.bpb);
  if (P) progStop();
  if (p.err) {
    $('perr').textContent = errText(p);
    return;
  }
  st.chips = chartChips(e.target.value, st.bpb, st.t, st.sc);
  save();
  progSel = 0;
  edit = -1;
  renderStrip();
  draw();
};
$('pbpm').oninput = e => {
  st.pbpm = +e.target.value;
  $('pbpmv').textContent = st.pbpm;
  save();
};
// Settings of the Progression drawing: saved and drawn again without stopping what plays.
function look(p) {
  Object.assign(st, p);
  save();
  ui();
}
['ptones', 'pguide', 'pnext'].forEach(id => ($(id).onclick = () => look({ [id]: !st[id] })));
$('pclick').onclick = () => {
  st.pclick = !st.pclick;
  save();
  toolbar(boxSw());
};
$('pcount').onclick = () => {
  st.pcount = !st.pcount;
  save();
  if (!P) $('pstat').textContent = idleText();
  toolbar(boxSw());
};
$('pback').onclick = () => {
  st.pback = !st.pback;
  save();
  toolbar(boxSw());
};
// Chips: a tap selects the chord and shows it on the neck; the pencil on the selected chip, or a double click,
// opens its editor (the pencil again closes it); × removes it; + adds a copy of the selected chip at the end and
// opens its editor. Dragging a chip sideways moves it.
$('bars').addEventListener('click', e => {
  if (dragged) return;
  if (e.target.closest('#chipadd')) {
    const base = st.chips[edit] || st.chips[progSel] || st.chips[st.chips.length - 1],
      ch = base ? Object.assign({}, base) : { d: 0, a: 0, q: 'tri', b: st.bpb };
    if (!base) ch.b = st.bpb;
    edit = progSel = st.chips.length;
    set({ chips: st.chips.concat([ch]) });
    return;
  }
  const x = e.target.closest('.cx');
  if (x) {
    const i = +x.dataset.ci,
      chips = st.chips.slice();
    chips.splice(i, 1);
    if (edit === i) edit = -1;
    else if (edit > i) edit--;
    if (progSel >= i && progSel > 0) progSel--;
    set({ chips });
    return;
  }
  const ed = e.target.closest('.ced');
  if (ed) {
    if (P) return;
    const i = +ed.dataset.ci;
    edit = edit === i ? -1 : i;
    progSel = i;
    renderStrip();
    draw();
    focusChip(i, edit === i ? '.ced' : '.card');
    return;
  }
  const c = e.target.closest('.card');
  if (!c || P) return;
  const i = +c.dataset.ci;
  if (i === progSel) return;
  // another chord: the editor, if open, closes (editing is a separate step)
  edit = -1;
  progSel = i;
  renderStrip();
  draw();
  focusChip(i, '.card');
});
$('bars').addEventListener('dblclick', e => {
  const c = e.target.closest('.card');
  if (!c || P || dragged) return;
  const i = +c.dataset.ci;
  edit = progSel = i;
  renderStrip();
  draw();
});
// renderStrip() rebuilds the chips: give the focus back to the control that had it.
function focusChip(i, sel) {
  const el = document.querySelector(`#bars ${sel}[data-ci="${i}"]`);
  if (el) el.focus();
}
let dragged = false;
{
  // Drag to reorder: after the pointer moves 8 px sideways from a chip, the chip follows it; on release it
  // goes before the chip under the pointer (or after the last one).
  let d = null;
  const chipsEls = () => [...document.querySelectorAll('#bars .chip')];
  $('bars').addEventListener('pointerdown', e => {
    const el = e.target.closest('.chip');
    if (!el || e.target.closest('.cx') || P || e.button) return;
    d = { el, i: +el.dataset.ci, x: e.clientX, y: e.clientY, on: false, to: null, id: e.pointerId };
    dragged = false;
  });
  $('bars').addEventListener('pointermove', e => {
    if (!d || e.pointerId !== d.id) return;
    const dx = e.clientX - d.x,
      dy = e.clientY - d.y;
    if (!d.on) {
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy)) return;
      d.on = true;
      d.el.setPointerCapture(e.pointerId);
      d.el.classList.add('drag');
    }
    d.el.style.transform = `translate(${dx}px,${dy}px)`;
    let to = st.chips.length;
    for (const c of chipsEls()) {
      if (c === d.el) continue;
      const r = c.getBoundingClientRect();
      if (e.clientY < r.bottom && e.clientX < r.left + r.width / 2 && e.clientY > r.top - 4) {
        to = +c.dataset.ci;
        break;
      }
      if (e.clientY < r.top - 4) {
        to = +c.dataset.ci;
        break;
      }
    }
    d.to = to;
    chipsEls().forEach(c => c.classList.toggle('dropat', +c.dataset.ci === to && c !== d.el));
    $('chipadd').classList.toggle('dropat', to === st.chips.length);
  });
  const end = e => {
    if (!d || e.pointerId !== d.id) return;
    const q = d;
    d = null;
    if (!q.on) return;
    dragged = true;
    setTimeout(() => (dragged = false));
    q.el.style.transform = '';
    q.el.classList.remove('drag');
    if (e.type === 'pointercancel' || q.to == null) return renderStrip();
    chipMove(q.i, q.to > q.i ? q.to - 1 : q.to);
    renderStrip();
  };
  $('bars').addEventListener('pointerup', end);
  $('bars').addEventListener('pointercancel', end);
}
$('celeft').onclick = () => chipMove(edit, edit - 1);
$('ceright').onclick = () => chipMove(edit, edit + 1);
$('cedel').onclick = () => {
  const chips = st.chips.slice();
  chips.splice(edit, 1);
  progSel = Math.max(0, Math.min(edit, chips.length - 1));
  edit = -1;
  set({ chips });
};
$('ceclose').onclick = () => {
  const i = edit;
  edit = -1;
  renderStrip();
  focusChip(i, '.ced');
};
// A built-in preset keeps the tonic (and the scale when it is of the preset's family); a saved one brings back
// its key, beats per bar and tempo.
function pickPreset(v) {
  if (v === 'save') return openSave();
  if (v === 'del') return delPreset();
  progSel = 0;
  edit = -1;
  if (String(v).startsWith('b:')) {
    const b = BUILTIN.find(x => 'b:' + x.id === v);
    if (b) {
      const sc = presetScale(b, st.sc),
        was = st.sc;
      set({ psel: v, chips: presetChips(b, sc), sc, chord: -1 });
      // say so when the preset changed the scale (a minor preset in a major scale, or the other way round)
      if (sc !== was) $('pnote').textContent = L('pr_scale', { s: $('now').textContent });
    }
    return;
  }
  const p = st.presets[+v];
  if (p) set({ psel: +v, chips: p.chips, bpb: p.bpb, pbpm: p.bpm, t: p.t, sc: p.sc, chord: -1 });
}
// Save as…: a small form under the strip's head; a name already saved is replaced.
function openSave() {
  saveOpen = true;
  $('pname').value = st.presets[st.psel] ? st.presets[st.psel].name : '';
  $('pnerr').textContent = '';
  ui();
  $('pname').focus();
  $('pname').select();
}
function closeSave() {
  saveOpen = false;
  ui();
  $('preset').querySelector('button').focus();
}
function delPreset() {
  const p = st.presets[st.psel];
  if (!p) return;
  const ps = st.presets.slice();
  ps.splice(st.psel, 1);
  set({ presets: ps, psel: null });
  $('pnote').textContent = L('pr_deleted', { n: p.name });
}
$('psave').onclick = () => {
  const name = $('pname').value.trim();
  $('pnerr').textContent = '';
  if (!name) {
    $('pnerr').textContent = L('e_name');
    $('pname').focus();
    return;
  }
  if (!st.chips.length) {
    $('pnerr').textContent = L('e_fix');
    return;
  }
  const p = { name, chips: st.chips, bpb: st.bpb, bpm: st.pbpm, t: st.t, sc: st.sc };
  const ps = st.presets.slice(),
    j = ps.findIndex(x => x.name === name);
  if (j >= 0) ps[j] = p;
  else ps.push(p);
  saveOpen = false;
  set({ presets: ps, psel: j >= 0 ? j : ps.length - 1 });
  $('pnote').textContent = L('saved', { n: name });
  $('preset').querySelector('button').focus();
};
$('pcancel').onclick = closeSave;
$('pname').oninput = () => {
  $('pnerr').textContent = '';
};
$('pname').onkeydown = e => {
  if (e.key !== 'Enter' && e.key !== 'Escape') return;
  e.preventDefault(); // focus moves to the Preset button: the key must not press it too
  if (e.key === 'Enter') $('psave').click();
  else closeSave();
};
$('pchartbtn').onclick = () => {
  chartOpen = !chartOpen;
  ui();
  if (chartOpen) $('chart').focus();
};
$('neck').addEventListener('click', e => {
  if (picking) {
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
  if (!playing) {
    cur = [s, f];
    draw();
    setTimeout(() => {
      if (!playing) {
        cur = null;
        draw();
      }
    }, 400);
  }
});
// Keyboard shortcuts. A key acts only when its control is shown (and enabled) in the current view, never while
// typing in a text field or a select, nor with Ctrl, Cmd, Alt or Meta held. On a focused button or slider, Space
// and the arrow keys keep their usual job; elsewhere (the page, the neck, the toolbar background) they are shortcuts.
const shown = el => !!el && !el.disabled && el.getClientRects().length > 0;
function openKeys() {
  const d = $('keys');
  if (!d.open) d.showModal();
}
$('keysbtn').onclick = openKeys;
$('export').onclick = exportXML;
$('keysclose').onclick = () => $('keys').close();
$('keys').addEventListener('click', e => {
  if (e.target === $('keys')) $('keys').close(); // a click on the backdrop
});
document.addEventListener('keydown', e => {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
  if ($('keys').open) return; // the help panel: Esc closes it (the browser does that for a modal dialog)
  if (e.key === 'Escape' && picking) {
    e.preventDefault();
    setPick(false);
    return;
  }
  const t = e.target,
    tag = t.tagName || '';
  if (
    (t.closest && t.closest('[role=listbox], [role=menu]')) || // an open menu keeps its keys
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    t.isContentEditable ||
    (tag === 'INPUT' && !['range', 'checkbox', 'radio', 'button'].includes(t.type))
  )
    return;
  const onCtl = !!(t.closest && t.closest('button, input, select, textarea, a[href]')),
    k = e.key,
    dig = /^(?:Digit|Numpad)([1-6])$/.exec(e.code || '');
  let el = null;
  if (k === ' ' || k === 'ArrowLeft' || k === 'ArrowRight' || k === 'ArrowUp' || k === 'ArrowDown') {
    if (onCtl) return;
    if (k === ' ') el = $('play');
    else if (k === 'ArrowLeft') el = $('cgprev');
    else if (k === 'ArrowRight') el = $('cgnext');
    else {
      const r = [$('bpm'), $('pbpm')].find(shown);
      if (!r) return;
      e.preventDefault();
      if (k === 'ArrowUp') r.stepUp();
      else r.stepDown();
      r.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
  } else if (k === 'b' || k === 'B') el = $('boxsw');
  else if (k === 'l' || k === 'L') el = $('loop');
  else if (k === 'd' || k === 'D') el = $('degsw');
  else if (k === 's' || k === 'S') el = $('pick');
  else if (k === 't' || k === 'T') el = $('ptones');
  else if (k === 'g' || k === 'G') el = $('pguide');
  else if (k === 'n' || k === 'N') el = $('pnext');
  else if (k === 'e' || k === 'E') el = $('export');
  else if (k === '?') {
    e.preventDefault();
    openKeys();
    return;
  } else if (dig || /^[1-6]$/.test(k)) el = document.querySelector(`#str button[data-v="${(dig ? dig[1] : k) - 1}"]`);
  else return;
  if (k === ' ') e.preventDefault(); // Space never scrolls the page when it is the Play shortcut
  if (!shown(el)) return;
  e.preventDefault();
  el.click();
});
document.querySelectorAll('[data-ic]').forEach(el => (el.outerHTML = icon(el.dataset.ic)));
ui();
