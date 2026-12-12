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
} from './music.js';
import { STR } from './strings.js';
import { pluck, clickAt, backAt, startScheduler, setOnBlocked } from './audio.js';
import { icon } from './icons.js';
import { menu, chip } from './ui-kit.js';
globalThis.__fn = {
  SC,
  cagedWindows,
  boxWin,
  boxNotes,
  boxAllowed,
  boxFit,
  runOctDn,
  runFreeDn,
  spell,
  model,
  runPath,
  seqFor,
  startOpts,
  parseChord,
  parseChart,
}; // for the browser tests
const CANON = 'A | E | F#m | C#m | D | A | D | E';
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
  setup: {}, // the setup panel, open or closed per view: { run: false } closes it in Diagonal run (missing = open)
  loop: false,
  chain: [],
  chart: CANON,
  bpb: 4,
  pbpm: 90,
  pclick: true,
  pback: true,
  psel: 0,
  presets: [{ name: 'Christmas Canon (A major)', chart: CANON, bpb: 4, bpm: 90, t: 9, sc: 'maj' }],
};
let st = Object.assign({}, DEF);
try {
  const s = JSON.parse(localStorage.getItem('fretnav.v1') || 'null');
  if (s) st = Object.assign(st, s);
  delete st.add; // the Added notes switch is gone: older saved states may still hold add: false
} catch (e) {}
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
  LDN = '#5ec8ff';
const esc = x =>
  String(x).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
let playing = false,
  R = null,
  cur = null,
  PROG = null,
  P = null,
  progSel = 0;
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
function renderStrip() {
  const p = parseChart(st.chart, st.bpb);
  $('perr').textContent = errText(p);
  PROG = p.err ? null : p;
  if (!PROG) {
    $('bars').innerHTML = '';
    return;
  }
  if (progSel >= PROG.events.length) progSel = 0;
  const by = [];
  PROG.events.forEach((e, i) => (by[e.bar] = by[e.bar] || []).push([e, i]));
  $('bars').innerHTML = Array.from(by, g =>
    g
      ? `<div class="bar">${g.map(([e, i]) => `<button type="button" class="card" data-ci="${i}" style="flex-grow:${e.beats}"><span class="cn">${esc(e.c.sym)}</span><span class="ct">${e.c.notes.join(' ')}</span><span class="pr"></span></button>`).join('')}</div>`
      : '',
  ).join('');
  markStrip();
}
function markStrip() {
  const on = P ? P.idx : progSel;
  document.querySelectorAll('#bars .card').forEach(c => {
    const i = +c.dataset.ci;
    c.classList.toggle('on', i === on);
    if (i !== on || !P) c.querySelector('.pr').style.width = '0';
  });
}
// Progression: one scheduler event per beat; one bar of count-in (always clicked), then the chart loops.
function progPlay() {
  if (P) {
    progStop();
    return;
  }
  const p = parseChart(st.chart, st.bpb);
  if (p.err) {
    $('perr').textContent = errText(p);
    return;
  }
  stop();
  PROG = p;
  P = { b: -st.bpb, idx: -1, last: false };
  P.sched = startScheduler({ lead: 0.12, step: progStep, show: progShow, done: progStop });
  if (!P.sched) {
    P = null;
    return;
  }
  syncPlay();
}
function progStep(time) {
  const spb = 60 / st.pbpm,
    tot = PROG.total,
    b = P.b,
    pos = b < 0 ? -1 : b % tot;
  if (b < 0) clickAt(time, b === -st.bpb);
  else if (st.pclick) clickAt(time, pos % st.bpb === 0);
  if (st.pback && b >= 0)
    PROG.events.forEach(e => {
      if (e.start >= pos && e.start < pos + 1) backAt(time + (e.start - pos) * spb, e.c, e.beats * spb);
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
  $('pstat').textContent = L('pstat_idle');
  markStrip();
  draw();
}
let chainOv = null,
  hint = null,
  mode = '',
  curCi = -1,
  clearArmed = null;
const pitch = n => OPEN[n[0]] + n[1];
function stop() {
  if (R) {
    const r = R;
    R = null;
    r.sched.stop();
  }
  playing = false;
  cur = null;
  chainOv = null;
  hint = null;
  mode = '';
  curCi = -1;
  syncPlay();
  markChain();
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
  // Play chain: a toggle, on while the chain plays
  const c = $('cplay'),
    con = playing && mode === 'chain';
  c.setAttribute('aria-pressed', String(con));
  c.setAttribute('aria-label', L(con ? 'stopchain' : 'playchain'));
  c.dataset.tip = L('kt', { t: L(con ? 'stopchain' : 'playchain'), k: 'C' });
}
// Runs, one string, box and chain: one scheduler event per eighth note at st.bpm.
function startSteps(steps, md) {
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
  mode = md;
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
  chainOv = x.ov || null;
  hint = x.hint || null;
  if (mode === 'chain' && x.ci !== curCi) {
    curCi = x.ci;
    markChain();
  }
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
  startSteps(
    q.map(n => ({ n })),
    'single',
  );
}
function itemState(it) {
  const S = Object.assign({}, st, {
    t: it.t,
    sc: it.sc,
    rdir: it.rdir,
    rstyle: it.rstyle,
    b3: it.b3,
    nps: it.nps,
    view: 'run',
  });
  const i = startOpts(S).findIndex(o => o[0] === it.ss && o[1] === it.sf);
  S.start = i < 0 ? 0 : i;
  return S;
}
function playChain() {
  if (playing) {
    stop();
    draw();
    return;
  }
  const steps = [];
  let lastP = null;
  st.chain.forEach((it, ci) => {
    const S = itemState(it),
      r = runPath(S, model(S)),
      ov = { t: S.t, sc: S.sc, rdir: S.rdir, rstyle: S.rstyle, b3: S.b3, nps: S.nps, start: S.start, view: 'run' };
    r.forEach((n, j) => {
      if (j === 0 && lastP === pitch(n)) return;
      steps.push({ n, ov, ci });
    });
    if (r.length) lastP = pitch(r[r.length - 1]);
  });
  if (!steps.length) return;
  for (let i = 0; i < steps.length; i++) {
    let j = i;
    while (j < steps.length && steps[j].ci === steps[i].ci) j++;
    const nx = j < steps.length ? steps[j] : st.loop ? steps[0] : null;
    if (nx && nx.ci !== steps[i].ci && j - i <= 3) steps[i].hint = nx.n;
  }
  startSteps(steps, 'chain');
}
// The chain in the setup panel: one chip per run (number, direction, start), each with a remove button, then a
// Clear all button. The hint text shows only while the chain is empty.
function renderChain() {
  const el = $('chain');
  if (!st.chain.length) {
    el.innerHTML = `<p class="empty">${esc(L('chainempty'))}</p>`;
    return;
  }
  el.innerHTML =
    st.chain
      .map((it, i) => {
        const S = itemState(it),
          nm = pretty(model(S).names[0]),
          up = it.rdir !== 'down';
        const lab = L('chip', {
          i: `<b>${i + 1}</b>`,
          n: esc(nm),
          arrow: `<b class="arr" style="color:${up ? LUP : LDN}">${up ? '↑' : '↓'}</b>`,
          s: it.ss + 1,
          f: it.sf,
        });
        const desc = L('chipdesc', {
          i: i + 1,
          n: nm,
          sc: L('scs_' + it.sc),
          d: L(up ? 'up' : 'down').toLowerCase(),
          s: it.ss + 1,
          f: it.sf,
          style: L(it.rstyle === 'oct' ? 'st_oct' : 'st_free'),
        });
        return chip({
          label: lab,
          tip: desc + ' ' + L('chiptip'),
          name: desc,
          remove: L('rmrun', { i: i + 1 }),
          attrs: `data-ci="${i}"`,
        });
      })
      .join('') +
    `<span class="clearwrap"><button type="button" class="tb-btn${clearArmed ? ' armed' : ''}" id="cclear" aria-label="${esc(L(clearArmed ? 'clearagain' : 'clearall'))}" data-tip="${esc(L(clearArmed ? 'clearagain' : 'clearall'))}">${icon('clear_all')}</button>${clearArmed ? `<span class="armtxt" role="status">${esc(L('clearagain'))}</span>` : ''}</span>`;
  markChain();
}
function markChain() {
  document
    .querySelectorAll('#chain .mk-chip')
    .forEach(c => c.classList.toggle('on', mode === 'chain' && +c.dataset.ci === curCi));
}
const boxOn = S => (S.view === 'map' && S.mbox) || (S.view === 'run' && S.rbox && mode !== 'chain');
// Redraws the neck. During chain playback, the run being played has its own key, scale and run settings (chainOv).
function draw() {
  drawNeck(chainOv ? Object.assign({}, st, chainOv) : st);
}
// Draws the neck for the state passed in, which hides the app state of the same name.
function drawNeck(st) {
  const m = model(st),
    NUT = 70,
    FW = 52,
    Y0 = 30,
    SP = 30;
  const fx = f => (f === 0 ? NUT - 24 : NUT + (f - 0.5) * FW),
    sy = s => Y0 + s * SP;
  let h = `<rect x="${NUT}" y="${Y0 - 16}" width="${FMAX * FW}" height="${5 * SP + 32}" rx="3" fill="#3a2217"/>`;
  // The box overlay: in Neck map it dims the notes outside the shape; in Diagonal run it only adds the outline,
  // and it is hidden during chain playback (the run changes under it).
  const BW = boxOn(st) ? boxWin(st) : null,
    inBox = new Set();
  if (BW) {
    // One outline around the shape's notes: on each string a band from its lowest to its highest note, half a fret
    // wider on each side (from in front of the nut when it holds an open string), as tall as the string spacing.
    const B = [];
    boxNotes(st, m, BW).forEach(([s, f]) => {
      inBox.add(s + '-' + f);
      const b = B[s] || (B[s] = [f, f]);
      b[0] = Math.min(b[0], f);
      b[1] = Math.max(b[1], f);
    });
    const xl = s => (B[s][0] === 0 ? NUT - 46 : NUT + (B[s][0] - 1) * FW),
      xr = s => NUT + B[s][1] * FW,
      top = s => sy(s) - SP / 2,
      ss = [0, 1, 2, 3, 4, 5].filter(s => B[s]),
      pts = [];
    ss.forEach(s => pts.push([xr(s), top(s)], [xr(s), top(s) + SP]));
    ss.slice()
      .reverse()
      .forEach(s => pts.push([xl(s), top(s) + SP], [xl(s), top(s)]));
    if (pts.length)
      h += `<polygon id="boxshape" points="${pts.map(p => p.join(',')).join(' ')}" fill="#f5b83d" fill-opacity=".16" stroke="#f5b83d" stroke-width="2" stroke-linejoin="miter"/>`;
  }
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
  const RP = st.view === 'run' ? runPath(st, m) : [],
    onP = new Set(RP.map(n => n[0] + '-' + n[1]));
  // Pick mode (Diagonal run): the roots that can start a run are bright and ringed; the rest is dimmed.
  const PK =
    picking && st.view === 'run' && !chainOv ? new Map(startOpts(st).map((o, i) => [o[0] + '-' + o[1], i])) : null;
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
  const pv = st.view === 'prog';
  let ch = st.chord >= 0 ? m.chords[st.chord] : null,
    nx = null;
  if (pv) {
    ch = null;
    if (PROG && PROG.events.length) {
      const i = P ? P.idx : Math.min(progSel, PROG.events.length - 1);
      if (i >= 0) ch = PROG.events[i].c;
      if (P && P.idx < 0) nx = PROG.events[0].c;
      else if (P && P.last) nx = PROG.events[(P.idx + 1) % PROG.events.length].c;
    }
  }
  const ring = (s, f, w, dash) =>
    `<circle cx="${fx(f)}" cy="${sy(s)}" r="17.5" fill="none" stroke="#ffffff" stroke-width="${w}"${dash ? ' stroke-dasharray="4 3"' : ''}/>`;
  for (let s = 0; s < 6; s++)
    for (let f = 0; f <= FMAX; f++) {
      const pc = (OPEN[s] + f) % 12,
        d = m.deg[pc],
        k = s + '-' + f,
        inP = onP.has(k);
      const inC = !!(ch && ch.pcs.includes(pc)),
        inN = !!(nx && nx.pcs.includes(pc) && !inC);
      if (inN) h += ring(s, f, 2, true);
      if (!d && !(pv && inC)) continue;
      let op = 1;
      if (st.view === 'run' && !inP) op = 0.22;
      if (st.view === 'one' && s !== st.str) op = 0.22;
      if (BW && st.view === 'map' && !inBox.has(k)) op = 0.22;
      if (pv && ch && !inC) op = 0.4;
      const pk = PK ? PK.get(k) : undefined;
      if (PK) op = pk != null ? 1 : 0.22;
      const c = d ? COL[d.role] : ['#8f8880', '#ffffff'];
      const lab = d ? (st.lab === 'n' ? pretty(d.name) : prettyD(d.dn)) : ch.nm[pc] || '';
      h += `<g data-s="${s}" data-f="${f}"${pk != null ? ` data-pick="${pk}"` : ''} style="cursor:${PK && pk == null ? 'default' : 'pointer'}" opacity="${op}">`;
      if (pk != null)
        h += `<circle class="pickring" cx="${fx(f)}" cy="${sy(s)}" r="17.5" fill="none" stroke="#ffffff" stroke-width="2.5"/>`;
      if (inC) h += ring(s, f, pv && pc === ch.pcs[0] ? 4.5 : 2.5, false);
      h += `<circle cx="${fx(f)}" cy="${sy(s)}" r="13" fill="${c[0]}"/><text x="${fx(f)}" y="${sy(s) + 4.5}" font-size="${lab.length >= 4 ? 10 : lab.length === 3 ? 11.5 : 13}" font-weight="600" text-anchor="middle" fill="${c[1]}" style="pointer-events:none">${lab}</text></g>`;
    }
  if (hint)
    h += `<circle cx="${fx(hint[1])}" cy="${sy(hint[0])}" r="19" fill="none" stroke="#ffffff" stroke-width="2.5" stroke-dasharray="4 3"/>`;
  if (cur) h += `<circle cx="${fx(cur[1])}" cy="${sy(cur[0])}" r="18" fill="none" stroke="#ffffff" stroke-width="3"/>`;
  $('neck').innerHTML = h;
}
// The toolbar above the neck: each control shows only in the views named in its data-for; data-mapbox controls
// (Neck map playback) need the box on in Neck map, data-boxon ones (shape navigation) need the box on. A group
// with nothing shown is hidden, so the dividers stay between visible groups only. data-free controls (notes per
// string) show only with the Free run style. The tune button shows in the views that have a setup panel.
function toolbar(bon) {
  const tb = $('tbar');
  tb.querySelectorAll('[data-for]').forEach(el => {
    el.hidden =
      !el.dataset.for.split(' ').includes(st.view) ||
      ('mapbox' in el.dataset && st.view === 'map' && !st.mbox) ||
      ('boxon' in el.dataset && !bon) ||
      ('free' in el.dataset && st.rstyle !== 'free');
  });
  tb.querySelectorAll('.tb-g').forEach(g => (g.hidden = ![...g.querySelectorAll('[data-for]')].some(el => !el.hidden)));
  const tog = (id, on, k, key, tip) => {
    const b = $(id);
    b.setAttribute('aria-pressed', String(!!on));
    b.setAttribute('aria-label', L(k));
    b.dataset.tip = key ? L('kt', { t: L(k), k: key }) : L(tip);
  };
  tog('loop', st.loop, 'loop', 'L');
  tog('pick', picking, 'pick', 'S');
  const btn = (id, k, key) => {
    $(id).setAttribute('aria-label', L(k));
    $(id).dataset.tip = L('kt', { t: L(k), k: key });
  };
  btn('cadd', 'addrun', 'A');
  $('cplay').disabled = !st.chain.length;
  btn('setupbtn', 'setup', 'T');
  $('setupbtn').setAttribute('aria-expanded', String(setupOpen()));
  tog('pclick', st.pclick, 'click', '', 't_click');
  tog('pback', st.pback, 'backing', '', 't_back');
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
    [kbd('A'), 'ks_add'],
    [kbd('C'), 'ks_chain'],
    [kbd('T'), 'ks_setup'],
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
  seg(
    'bpb',
    [
      [2, '2'],
      [3, '3'],
      [4, '4'],
      [6, '6'],
    ],
    st.bpb,
    v => set({ bpb: +v }),
  );
  if (document.activeElement !== $('chart')) $('chart').value = st.chart;
  $('pbpm').value = st.pbpm;
  $('pbpmv').textContent = st.pbpm;
  $('preset').innerHTML = st.presets.length
    ? st.presets
        .map((p, i) => `<option value="${i}"${i === st.psel ? ' selected' : ''}>${esc(p.name)}</option>`)
        .join('')
    : `<option value="-1">${esc(L('nopresets'))}</option>`;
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
  $('b3lab').textContent = L(st.rdir === 'down' ? 'b3dn' : 'b3up');
  const ex = a => a.map(pretty).join(' ');
  seg(
    'b3',
    st.rdir === 'down'
      ? [
          ['root', L('b3_root_dn'), L('t_b3_root_dn', { a: ex(['A', 'G', 'E']), b: ex(['D', 'C']) })],
          ['next', L('b3_next_dn'), L('t_b3_next_dn', { a: ex(['A', 'G']), b: ex(['E', 'D', 'C']) })],
        ]
      : [
          ['root', L('b3_root_up'), L('t_b3_root_up')],
          ['next', L('b3_next_up'), L('t_b3_next_up')],
        ],
    st.b3,
    v => set({ b3: v }),
  );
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
  seg(
    'rstyle',
    [
      ['oct', icon('trending_up'), L('oct') + '. ' + (st.rdir === 'down' ? H('octdn') : H('oct')), L('oct')],
      ['free', icon('gesture'), L('free') + '. ' + (st.rdir === 'down' ? H('freedn') : H('run')), L('free')],
    ],
    st.rstyle,
    v => set({ rstyle: v }),
  );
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
  const so = startOpts(st);
  if (st.start >= so.length) st.start = 0;
  menu($('start'), {
    items: so.map((o, i) => [i, L('startopt', { n: pretty(m.names[0]), s: o[0] + 1, f: o[1] })]),
    value: st.start,
    label: L('start'),
    onSelect: v => set({ start: +v }),
  });
  // The box overlay: one switch per view (st.mbox, st.rbox), one shape for both (st.cg). In Diagonal run only the
  // shapes that overlap the run are allowed: when the run changes, the shape moves to the nearest allowed one.
  const bon = st.view === 'run' ? st.rbox : st.mbox,
    bsw = $('boxsw');
  if (st.view === 'run' && st.rbox) st.cg = boxFit(st, m);
  bsw.setAttribute('aria-pressed', String(!!bon));
  bsw.setAttribute('aria-label', L('box'));
  bsw.dataset.tip = L('kt', { t: L('box'), k: 'B' }) + '. ' + L(st.view === 'run' ? 't_box_run' : 't_box_map');
  bsw.onclick = () => {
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
  document.querySelectorAll('#ctx [data-for]').forEach(g => {
    g.style.display = g.dataset.for.split(' ').includes(st.view) ? '' : 'none';
  });
  if (st.rstyle !== 'oct' || seven) $('b3wrap').style.display = 'none';
  // The setup panel under the toolbar is hidden when the view has nothing in it (Neck map, One string).
  $('setup').hidden = ![...document.querySelectorAll('#ctx [data-for]')].some(g => g.style.display !== 'none');
  setupShow(false);
  toolbar(bon);
  applyStatic();
  if (!P) $('pstat').textContent = L('pstat_idle');
  syncPlay();
  const TT = {
    view: st.view === 'run' ? H('runview') : H(st.view),
    scale: pretty(m.names[0]) + ' ' + L('scl_' + st.sc) + ': ' + m.s.idx.map(i => prettyD(m.dn[i])).join(' ') + '.',
    nn: L('t_nn'),
    start: L(st.rdir === 'down' ? 't_start_dn' : 't_start_up') + ' ' + L('t_start_pick'),
    b3: L(st.rdir === 'down' ? 't_b3_dn' : 't_b3_up'),
    chart: L('t_chart'),
    chain: L('t_chain'),
  };
  renderChain();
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
    lh += `<span><span class="dot ring"></span>${esc(L('curchord'))}</span><span><span class="dot ring next"></span>${esc(L('nextchord'))}</span><span><span class="dot grey"></span>${esc(L('outscale'))}</span>`;
  else if (st.chord >= 0) lh += `<span><span class="dot ring"></span>${esc(L('chordtone'))}</span>`;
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
// The setup panel under the toolbar (a Material expansion panel): open or closed per view, remembered in st.setup.
// The height animates (CSS grid rows); while it moves, the content is clipped, then menus may overflow it.
const setupOpen = () => !st.setup || st.setup[st.view] !== false;
let setupTimer = null;
function setupShow(animate) {
  const el = $('setup'),
    on = setupOpen();
  if (el.classList.contains('open') === on) return;
  clearTimeout(setupTimer);
  const anim = animate && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.classList.toggle('anim', anim);
  el.classList.toggle('open', on);
  el.classList.remove('idle');
  el.querySelector('.setup-clip').inert = !on;
  const end = () => {
    el.classList.remove('anim');
    if (on) el.classList.add('idle');
  };
  if (anim) setupTimer = setTimeout(end, 260);
  else end();
}
$('setupbtn').onclick = () => {
  st.setup = Object.assign({}, st.setup, { [st.view]: !setupOpen() });
  save();
  setupShow(true);
  $('setupbtn').setAttribute('aria-expanded', String(setupOpen()));
};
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
$('cplay').onclick = playChain;
// Loop, Click and Backing change the setting without stopping what plays.
$('loop').onclick = () => {
  st.loop = !st.loop;
  save();
  toolbar(st.view === 'run' ? st.rbox : st.mbox);
};
$('cadd').onclick = () => {
  const so = startOpts(st),
    s0 = so[Math.min(st.start, so.length - 1)];
  if (!s0 || !runPath(st, model(st)).length) return;
  set({
    chain: st.chain.concat([
      { t: st.t, sc: st.sc, rdir: st.rdir, rstyle: st.rstyle, b3: st.b3, nps: st.nps, ss: s0[0], sf: s0[1] },
    ]),
  });
};
// Clear all asks twice: the first click arms it for 3 s and says so.
function clearChain() {
  if (!st.chain.length) return;
  if (clearArmed) {
    clearTimeout(clearArmed);
    clearArmed = null;
    set({ chain: [] });
    return;
  }
  clearArmed = setTimeout(() => {
    clearArmed = null;
    renderChain();
  }, 3000);
  renderChain();
  $('cclear').focus();
}
$('chain').addEventListener('click', e => {
  const c = e.target.closest('[data-ci]'),
    rm = e.target.closest('.mk-chip-x'),
    ld = e.target.closest('.mk-chip-b');
  if (e.target.closest('#cclear')) clearChain();
  else if (c && rm) {
    const ch = st.chain.slice(),
      i = +c.dataset.ci;
    ch.splice(i, 1);
    set({ chain: ch });
    // keep the keyboard focus in the row: on the next chip, or the one before, or Clear all
    const n = document.querySelectorAll('#chain .mk-chip-b');
    if (n.length) n[Math.min(i, n.length - 1)].focus();
  } else if (c && ld) {
    const it = st.chain[+c.dataset.ci],
      S = itemState(it);
    set({
      t: S.t,
      sc: S.sc,
      rdir: S.rdir,
      rstyle: S.rstyle,
      b3: S.b3,
      nps: S.nps,
      start: S.start,
      view: 'run',
      chord: -1,
    });
  }
});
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
    if (tipEl) tipEl.removeAttribute('aria-expanded');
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
$('chart').oninput = e => {
  st.chart = e.target.value;
  save();
  if (P) progStop();
  progSel = 0;
  renderStrip();
  draw();
};
$('pbpm').oninput = e => {
  st.pbpm = +e.target.value;
  $('pbpmv').textContent = st.pbpm;
  save();
};
$('pclick').onclick = () => {
  st.pclick = !st.pclick;
  save();
  toolbar(false);
};
$('pback').onclick = () => {
  st.pback = !st.pback;
  save();
  toolbar(false);
};
$('bars').addEventListener('click', e => {
  const c = e.target.closest('.card');
  if (!c || P) return;
  progSel = +c.dataset.ci;
  markStrip();
  draw();
});
$('preset').onchange = e => {
  const i = +e.target.value,
    p = st.presets[i];
  if (!p) return;
  progSel = 0;
  set({ psel: i, chart: p.chart, bpb: p.bpb, pbpm: p.bpm, t: p.t, sc: p.sc, chord: -1 });
};
$('psave').onclick = () => {
  const name = $('pname').value.trim();
  $('pnerr').textContent = '';
  if (!name) {
    $('pnerr').textContent = L('e_name');
    return;
  }
  if (parseChart(st.chart, st.bpb).err) {
    $('pnerr').textContent = L('e_fix');
    return;
  }
  const p = { name, chart: st.chart, bpb: st.bpb, bpm: st.pbpm, t: st.t, sc: st.sc };
  const ps = st.presets.slice(),
    j = ps.findIndex(x => x.name === name);
  if (j >= 0) ps[j] = p;
  else ps.push(p);
  $('pname').value = '';
  set({ presets: ps, psel: j >= 0 ? j : ps.length - 1 });
  $('pnerr').textContent = L('saved');
};
$('pdel').onclick = () => {
  if (!st.presets[st.psel]) return;
  const ps = st.presets.slice();
  ps.splice(st.psel, 1);
  set({ presets: ps, psel: 0 });
};
$('pname').oninput = () => {
  $('pnerr').textContent = '';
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
  else if (k === 'a' || k === 'A') el = $('cadd');
  else if (k === 'c' || k === 'C') el = $('cplay');
  else if (k === 't' || k === 'T') el = $('setupbtn');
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
