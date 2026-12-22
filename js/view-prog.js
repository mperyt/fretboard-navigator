// Neckster: Progression: the chord strip (chips, chip editor, dragging, presets, Save as…, Edit as text) and the
// chord display controls in the toolbar.
import {
  pretty,
  tonicName,
  parseChart,
  chipEvents,
  chartChips,
  chipsChart,
  chipChord,
  chipRN,
  chipQ,
  chipRoot,
  buildChord,
  QPICK,
  BUILTIN,
  presetScale,
  presetChips,
  shareCode,
  shareRead,
  presetModified,
} from './music.js';
import { icon } from './icons.js';
import { $, esc, seg, menu } from './ui-kit.js';
import { st, save, rt } from './state.js';
import { L, errText } from './i18n.js';
import { progStop, idleText, soundChip } from './prog-play.js';
import { set, ui, draw } from './app.js';
import { practiceUi, markPractice } from './prog-practice.js';
// "1 beat", "2 beats" (FR « 1 temps », « 2 temps »).
export const beatsText = b => L(b === 1 ? 'beats_1' : 'beats_n', { n: +b.toFixed(2) });
// Progression strip: the chart as text and the Save as… form, shown under the strip's head (not saved)
let chartOpen = false,
  saveOpen = false,
  shareOpen = false;
export const progEv = () => chipEvents(st.chips, st.t, st.sc, st.bpb);
export // The chord chips above the neck, grouped in bars by where they start; + adds one at the end.
function renderStrip() {
  const p = progEv();
  $('perr').textContent = '';
  rt.PROG = p.err ? null : p;
  if (rt.edit >= st.chips.length) rt.edit = -1;
  if (rt.PROG && rt.progSel >= rt.PROG.events.length) rt.progSel = 0;
  const by = [];
  if (rt.PROG) rt.PROG.events.forEach(e => (by[e.bar] = by[e.bar] || []).push(e));
  // A tap on a card selects the chord (the neck shows it); the pencil on the selected chip (or a double click on any
  // chip) opens the editor.
  const chip = e =>
    `<div class="chip${e.i === rt.edit ? ' edit' : ''}${e.i === rt.progSel ? ' sel' : ''}" data-ci="${e.i}" style="flex-grow:${e.beats}"><button type="button" class="card" data-ci="${e.i}" aria-label="${esc(L('chip_aria', { n: e.i + 1, rn: e.c.rn, c: e.c.sym, b: beatsText(e.beats) }))}" aria-pressed="${e.i === rt.progSel}"><span class="cn">${esc(e.c.rn)}</span><span class="cs">${esc(e.c.sym)}<small>${esc(beatsText(e.beats))}</small></span><span class="ct">${esc(e.c.notes.join(' '))}</span><span class="pr"></span></button><button type="button" class="cx" data-ci="${e.i}" aria-label="${esc(L('chip_del', { n: e.i + 1 }))}" data-tip="${esc(L('chip_del', { n: e.i + 1 }))}">${icon('close')}</button><button type="button" class="ced" data-ci="${e.i}" aria-label="${esc(L('chip_edit', { n: e.i + 1 }))}" data-tip="${esc(L('chip_edit', { n: e.i + 1 }))}" aria-expanded="${e.i === rt.edit}" aria-controls="chipedit">${icon('edit')}</button></div>`;
  $('bars').innerHTML =
    by
      .map(g =>
        g
          ? `<div class="bar" style="grid-column:span ${Math.min(16, Math.max(4, Math.round(g.reduce((a, e) => a + e.beats, 0))))}">${g.map(chip).join('')}</div>`
          : '',
      )
      .join('') +
    `<button type="button" class="cadd" id="chipadd" aria-label="${esc(L('chip_add'))}" data-tip="${esc(L('chip_add'))}">${icon('add')}</button>`;
  if (!rt.PROG) $('perr').textContent = L('e_nochips');
  chipEditor();
  markStrip();
}
export // The editor of chip `rt.edit`: degree, triad / seventh / chromatic (♭ ♮ ♯ and any quality), beats, move, remove.
function chipEditor() {
  const box = $('chipedit'),
    ch = st.chips[rt.edit];
  box.hidden = !ch || !!rt.P;
  if (box.hidden) return;
  const chrom = ch.a !== 0 || (ch.q !== 'tri' && ch.q !== '7th'),
    c = chipChord(ch, st.t, st.sc);
  $('cehead').textContent = L('chip_n', { n: rt.edit + 1, m: st.chips.length }) + ': ' + c.rn + ' · ' + c.sym;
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
  $('celeft').disabled = rt.edit === 0;
  $('ceright').disabled = rt.edit === st.chips.length - 1;
}
// Change the open chip; the preset keeps its name in the menu, marked as modified (presetModified).
function chipSet(patch) {
  const chips = st.chips.slice();
  chips[rt.edit] = Object.assign({}, chips[rt.edit], patch);
  set({ chips });
}
function chipMove(from, to) {
  if (to < 0 || to >= st.chips.length || to === from) return;
  const chips = st.chips.slice(),
    [x] = chips.splice(from, 1);
  chips.splice(to, 0, x);
  if (rt.edit === from) rt.edit = to;
  rt.progSel = to;
  set({ chips });
}
export function markStrip() {
  const on = rt.P ? rt.P.idx : rt.progSel;
  document.querySelectorAll('#bars .card').forEach(c => {
    const i = +c.dataset.ci;
    c.classList.toggle('on', i === on);
    if (i !== on || !rt.P) c.querySelector('.pr').style.width = '0';
  });
  // no editing while the progression plays
  document.querySelectorAll('#bars .ced').forEach(b => (b.disabled = !!rt.P));
  markPractice();
}
// Selecting a chord, from a chip or from the Practice strip: the neck shows it, the status line says where Play
// starts, and with sound it plays once as the backing does. Not while the progression plays (it changes nothing
// then), and it never opens the editor (selecting another chord closes it). Playback starts on a chord's first beat
// (progFrom): there is no seeking inside a chord.
export function selectChord(i, sound) {
  if (rt.P || !rt.PROG || !rt.PROG.events[i]) return;
  if (sound) soundChip(rt.PROG.events[i]);
  if (i === rt.progSel) return;
  rt.edit = -1;
  rt.progSel = i;
  renderStrip();
  draw();
  $('pstat').textContent = idleText();
}
// The chart typed as text when it does not read (its error, else ''): it is not lost, and Back to practice waits.
export function chartDraft() {
  const v = $('chart').value;
  if (!chartOpen || chartKey(v) === chartKey(chartRead)) return '';
  const p = parseChart(v, st.bpb);
  return p.err ? errText(p) : '';
}
// The strip's head (beats per bar, Edit as text, presets, transpose), the chips, and the chord display chips.
export function progUi() {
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
  const sb = $('psharebtn');
  sb.setAttribute('aria-expanded', String(shareOpen));
  sb.setAttribute('aria-label', L('share_btn'));
  sb.dataset.tip = L('t_share');
  $('psharebox').hidden = !shareOpen;
  if (shareOpen) $('plink').value = shareLink();
  if (document.activeElement !== $('chart')) chartRead = $('chart').value = chipsChart(st.chips, st.t, st.sc, st.bpb);
  $('pbpm').value = st.pbpm;
  $('pbpmv').textContent = st.pbpm;
  presetMenu();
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
  practiceUi();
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
}
// Typing a chart (letter chords) replaces the chips when it reads; an error leaves them as they are. A change of
// spaces only leaves them as they are too (chartRead: the text the chips were last made from or shown as).
let chartRead = '';
const chartKey = v =>
  v
    .replace(/\s+/g, ' ')
    .replace(/ ?\| ?/g, '|')
    .trim();
$('chart').oninput = e => {
  if (chartKey(e.target.value) === chartKey(chartRead)) {
    if (chartRead) $('perr').textContent = '';
    return;
  }
  const p = parseChart(e.target.value, st.bpb);
  if (rt.P) progStop();
  if (p.err) {
    $('perr').textContent = errText(p);
    return;
  }
  chartRead = e.target.value;
  st.chips = chartChips(e.target.value, st.bpb, st.t, st.sc);
  save();
  rt.progSel = 0;
  rt.edit = -1;
  renderStrip();
  draw();
};
$('pbpm').oninput = e => {
  st.pbpm = +e.target.value;
  $('pbpmv').textContent = st.pbpm;
  save();
  presetMenu();
};
// Presets: the built-in progressions, then the saved ones, then the actions Save as… and Delete (a saved one).
// psel: 'b:<id>' or the index of a saved one. Also called when the tempo slider moves (the mark may change).
// The presets to choose from: built-ins, then saved ones (also the list under the chart's name in Practice).
export function presetItems() {
  return BUILTIN.map(b => ['b:' + b.id, L('pr_' + b.id)]).concat(st.presets.map((p, i) => [i, p.name]));
}
function presetMenu() {
  const pitems = presetItems();
  const known = pitems.some(x => String(x[0]) === String(st.psel)),
    mine = st.presets[st.psel],
    mod = known && presetModified(st);
  pitems.push(['save', L('pr_save'), true]);
  if (mine) pitems.push(['del', L('pr_del', { n: mine.name })]);
  menu($('preset'), {
    items: pitems,
    value: known ? st.psel : null,
    text: known ? undefined : L('preset'),
    label: L('preset'),
    chip: true,
    tip: mod ? L('t_pmod') : L('t_preset'),
    // changed since it was picked: an asterisk and italics (picking it again brings it back)
    mark: mod ? { icon: 'asterisk', label: L('pr_mod') } : null,
    always: true, // picking the same preset again brings it back as saved
    onSelect: v => pickPreset(v),
  });
}

// Settings of the Progression drawing: saved and drawn again without stopping what plays.
function look(p) {
  Object.assign(st, p);
  save();
  ui();
}
['ptones', 'pguide', 'pnext'].forEach(id => ($(id).onclick = () => look({ [id]: !st[id] })));
// Chips: a tap selects the chord and shows it on the neck; the pencil on the selected chip, or a double click,
// opens its editor (the pencil again closes it); × removes it; + adds a copy of the selected chip at the end and
// opens its editor. Dragging a chip sideways moves it.
$('bars').addEventListener('click', e => {
  if (dragged) return;
  if (e.target.closest('#chipadd')) {
    const base = st.chips[rt.edit] || st.chips[rt.progSel] || st.chips[st.chips.length - 1],
      ch = base ? Object.assign({}, base) : { d: 0, a: 0, q: 'tri', b: st.bpb };
    if (!base) ch.b = st.bpb;
    rt.edit = rt.progSel = st.chips.length;
    set({ chips: st.chips.concat([ch]) });
    return;
  }
  const x = e.target.closest('.cx');
  if (x) {
    const i = +x.dataset.ci,
      chips = st.chips.slice();
    chips.splice(i, 1);
    if (rt.edit === i) rt.edit = -1;
    else if (rt.edit > i) rt.edit--;
    if (rt.progSel >= i && rt.progSel > 0) rt.progSel--;
    set({ chips });
    return;
  }
  const ed = e.target.closest('.ced');
  if (ed) {
    if (rt.P) return;
    const i = +ed.dataset.ci;
    rt.edit = rt.edit === i ? -1 : i;
    rt.progSel = i;
    renderStrip();
    draw();
    focusChip(i, rt.edit === i ? '.ced' : '.card');
    return;
  }
  const c = e.target.closest('.card');
  if (!c || rt.P) return;
  const i = +c.dataset.ci;
  // the chord sounds (once for a double click, which opens the editor); another chord: the editor, if open, closes
  // (editing is a separate step)
  const was = rt.progSel;
  selectChord(i, e.detail < 2);
  if (i !== was) focusChip(i, '.card');
});
$('bars').addEventListener('dblclick', e => {
  const c = e.target.closest('.card');
  if (!c || rt.P || dragged) return;
  const i = +c.dataset.ci;
  rt.edit = rt.progSel = i;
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
    if (!el || e.target.closest('.cx') || rt.P || e.button) return;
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
$('celeft').onclick = () => chipMove(rt.edit, rt.edit - 1);
$('ceright').onclick = () => chipMove(rt.edit, rt.edit + 1);
$('cedel').onclick = () => {
  const chips = st.chips.slice();
  chips.splice(rt.edit, 1);
  rt.progSel = Math.max(0, Math.min(rt.edit, chips.length - 1));
  rt.edit = -1;
  set({ chips });
};
$('ceclose').onclick = () => {
  const i = rt.edit;
  rt.edit = -1;
  renderStrip();
  focusChip(i, '.ced');
};
// A built-in preset keeps the tonic (and the scale when it is of the preset's family); a saved one brings back
// its key, beats per bar and tempo.
export function pickPreset(v) {
  if (v === 'save') return openSave(null);
  if (v === 'del') return delPreset();
  rt.progSel = 0;
  rt.edit = -1;
  if (String(v).startsWith('b:')) {
    const b = BUILTIN.find(x => 'b:' + x.id === v);
    if (b) {
      const sc = presetScale(b, st.sc),
        was = st.sc;
      set({ psel: v, pbase: { id: v, sc, bpb: st.bpb, bpm: st.pbpm }, chips: presetChips(b, sc), sc, chord: -1 });
      // say so when the preset changed the scale (a minor preset in a major scale, or the other way round)
      if (sc !== was) $('pnote').textContent = L('pr_scale', { s: pretty(tonicName(st.t, sc)) + ' ' + L('scl_' + sc) });
    }
    return;
  }
  const p = st.presets[+v];
  if (p) set({ psel: +v, chips: p.chips, bpb: p.bpb, pbpm: p.bpm, t: p.t, sc: p.sc, chord: -1 });
}
// Save as…: a small form under the strip's head; a name already saved is replaced. name: the name to suggest
// (a shared progression's), else the chosen saved preset's.
function openSave(name) {
  saveOpen = true;
  $('pname').value = name ?? (st.presets[st.psel] ? st.presets[st.psel].name : '');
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
// Share: a link to the progression, its key, beats per bar and tempo, and its preset's name (#p= and a code,
// shareCode). The link goes to this site; from the single file opened from disk, to the hosted one.
function shareLink() {
  const b = BUILTIN.find(x => 'b:' + x.id === st.psel),
    name = st.presets[st.psel] ? st.presets[st.psel].name : b ? L('pr_' + b.id) : '';
  const here = /^https?:$/.test(location.protocol) && !/claude\.ai|claudeusercontent|anthropic/.test(location.hostname);
  const base = here ? location.origin + location.pathname : 'https://neckster.pages.dev/';
  return base + '#p=' + shareCode({ name, chips: st.chips, bpb: st.bpb, bpm: st.pbpm, t: st.t, sc: st.sc });
}
function copyLink() {
  const el = $('plink');
  el.focus();
  el.select();
  const ok = () => ($('pnote').textContent = L('sh_copied')),
    no = () => ($('pnote').textContent = L('sh_copyfail'));
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(el.value).then(ok, no);
    else no();
  } catch (e) {
    no();
  }
}
$('psharebtn').onclick = () => {
  shareOpen = !shareOpen;
  ui();
  if (shareOpen) copyLink();
  else $('pnote').textContent = '';
};
$('pcopy').onclick = copyLink;
$('pshclose').onclick = () => {
  shareOpen = false;
  $('pnote').textContent = '';
  ui();
  $('psharebtn').focus();
};
$('plink').onkeydown = e => {
  if (e.key !== 'Escape') return;
  e.preventDefault();
  $('pshclose').click();
};
// Opening a shared link (#p=…): the progression, its key and tempo replace the chips (nothing else changes, no
// preset is touched), Progression opens and the Save as… form offers its name (made unique: a saved preset of that
// name is never replaced unasked). A link this version cannot read changes nothing and says so. The hash is then
// removed, so a reload does not open it again.
export function openShared() {
  const m = /^#p=(.*)$/.exec(location.hash);
  if (!m) return;
  try {
    history.replaceState(null, '', location.pathname + location.search);
  } catch (e) {}
  let code = m[1];
  try {
    code = decodeURIComponent(code);
  } catch (e) {}
  const r = shareRead(code);
  if (r.err) {
    set({ view: 'prog' });
    $('pnote').textContent = L(r.err);
    return;
  }
  const p = r.p,
    base = p.name || L('sh_name');
  let name = base;
  for (let k = 2; st.presets.some(x => x.name === name); k++) name = base + ' (' + k + ')';
  rt.progSel = 0;
  rt.edit = -1;
  shareOpen = chartOpen = false;
  set({ view: 'prog', chips: p.chips, t: p.t, sc: p.sc, bpb: p.bpb, pbpm: p.bpm, psel: null, chord: -1 });
  openSave(name);
  $('pnote').textContent = L('sh_opened', { n: base });
}
window.addEventListener('hashchange', openShared);
