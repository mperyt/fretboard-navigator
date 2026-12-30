// Neckster: the progressions as things that are kept: the list under the chart's name, New progression…, Save, and the
// More menu (Save as…, Rename…, Revert to saved, Clear chords…, Delete progression…), and what is not saved yet.
//
// The chart on screen (st.chips and its key st.t, st.csc, meter st.bpb, tempo st.pbpm) is a working copy. Its source,
// st.psel, says what Save does with it:
// - the index of a record of st.presets ({name, chips, bpb, bpm, t, sc}): the user's own, Save writes it in place;
// - 'b:<id>', a built-in: never written, Save is Save as…;
// - null: a chart that was never saved (a shared link, st.pshared its name; or typed without a preset): Save as… too.
// A record is only ever found by st.psel, never by its name.
// Everything that replaces the chart goes through guard(), which offers Save / Discard / Cancel first when the chart is
// not saved. Every question and form is one step of the one dialog (#pdlg). What must be kept is written first: when the
// browser refuses to write it, nothing changes and the dialog says so.
import { BUILTIN, SC, presetModified, tonicName, pretty, nameKey, freeName } from './music.js';
import { STR } from './strings.js';
import { $, menu, seg } from './ui-kit.js';
import { st, save, rt } from './state.js';
import { L } from './i18n.js';
import { ui } from './app.js';
import { compact } from './pan.js';
import { progStop } from './prog-play.js';
import {
  change,
  chartDraft,
  dropDraft,
  closePanels,
  openText,
  toggleReharm,
  toggleShare,
  suggestScale,
  chartKeyName,
  chartSc,
} from './view-prog.js';

// ---------- The source of the chart, and whether it is saved ----------
const mine = () => (typeof st.psel === 'number' ? st.presets[st.psel] : undefined);
const builtin = () => BUILTIN.find(b => 'b:' + b.id === st.psel);
// The chart's name: its source's, a shared chart's, or '' (typed, never saved).
export function sourceName() {
  const b = builtin();
  return mine() ? mine().name : b ? L('pr_' + b.id) : st.pshared || '';
}
const shownName = () => sourceName() || L('pp_untitled');
// Why the chart's name carries an asterisk: 'pr_mod' (differs from its source), 'pr_unsaved' (never saved), or ''.
export const chartMark = () =>
  mine() || builtin() ? (presetModified(st) ? 'pr_mod' : '') : st.chips.length ? 'pr_unsaved' : '';
// Something would be lost if the chart was replaced: a text that does not read counts.
const unsaved = () => !!chartMark() || !!chartDraft();
// The working copy as a record.
const record = name => ({ name, chips: st.chips, bpb: st.bpb, bpm: st.pbpm, t: st.t, sc: chartSc() });
// Writes the state with this patch, before anything changes on screen. False: the browser refused.
const store = patch => save({ ...st, ...patch });
// A change that is no change of the music (Save, a name): what plays goes on.
function live(patch, note) {
  Object.assign(st, patch);
  ui();
  $('pnote').textContent = note;
}

// ---------- The list under the chart's name ----------
// New, the built-ins, then the saved ones; in Practice and in Edit.
export function nameMenu(host, chip) {
  const why = chartMark();
  const items = [['new', '+ ' + L('pf_new_m')]]
    .concat(BUILTIN.map((b, i) => ['b:' + b.id, L('pr_' + b.id), !i]))
    .concat(st.presets.map((p, i) => [i, p.name, !i]));
  menu(host, {
    items,
    value: mine() || builtin() ? st.psel : null,
    text: shownName(),
    label: L('preset'),
    chip,
    tip: shownName() + '. ' + L(why ? 't_' + why : 't_preset'),
    // not saved: an asterisk and italics
    mark: why ? { icon: 'asterisk', label: L(why) } : null,
    always: true, // the same one again brings it back as saved
    onSelect: pickPreset,
  });
}
// What makes progression v (st.psel) the chart. It never changes the scale being practised: a progression brings its
// own key scale (csc). A built-in keeps the tonic, the beats per bar and the tempo; a saved one brings back its own.
function loading(v, presets = st.presets) {
  const b = BUILTIN.find(x => 'b:' + x.id === v),
    p = presets[v];
  if (b)
    return {
      psel: v,
      pbase: { id: v, bpb: st.bpb, bpm: st.pbpm },
      pshared: '',
      chips: b.chips,
      csc: b.sc,
      ct: st.t,
      chord: -1,
    };
  return {
    psel: +v,
    pshared: '',
    chips: p.chips,
    bpb: p.bpb,
    pbpm: p.bpm,
    t: p.t,
    csc: SC[p.sc].par,
    ct: p.t,
    chord: -1,
  };
}
const scaleOf = v => (typeof v === 'number' ? st.presets[v].sc : BUILTIN.find(b => 'b:' + b.id === v).sc);
function load(v) {
  dropDraft();
  change(loading(v), { sel: 0, edit: -1 });
  suggestScale(scaleOf(v));
}
export function pickPreset(v) {
  if (v === 'new') return newProgression();
  if (String(v) !== String(st.psel)) return guard(() => load(v));
  if (unsaved()) revert();
  else if (!rt.P) load(v);
}

// ---------- Save and More ----------
export function filesUi() {
  $('pserr').textContent = ''; // until the next change
  nameMenu($('preset'), true);
  saveUi();
  const own = !!mine(),
    src = own || !!builtin(),
    ph = compact(),
    has = st.chips.length > 0;
  const items = [
    own && ['saveas', L('pr_save')],
    own && ['rename', L('pf_rename_m')],
    src && unsaved() && ['revert', L('pf_revert')],
    // a phone: the buttons that have no room in the row
    ph && ['text', L('chart_btn'), true],
    ph && has && ['reharm', L('rh_btn')],
    ph && has && ['share', L('share_btn')],
    (has || !!chartDraft()) && ['clear', L('pf_clear_m'), true],
    own && ['del', L('pf_del_m'), true],
  ].filter(Boolean);
  $('pmore').hidden = !items.length;
  menu($('pmore'), {
    items,
    actions: true,
    label: L('pf_more'),
    icon: 'more_horiz',
    text: '',
    tip: L('pf_more'),
    onSelect: k =>
      ({
        saveas: () => saveAs(),
        rename,
        revert,
        text: () => openText($('chartbox').hidden),
        reharm: toggleReharm,
        share: toggleShare,
        clear,
        del,
      })[k](),
  });
}
// Save: filled when there is something to save; on a chart that is not the user's own it is Save as….
export function saveUi() {
  const b = $('psave'),
    own = !!mine(),
    un = unsaved(),
    k = own ? 'save' : 'pr_save';
  $('psavet').textContent = L(k);
  b.setAttribute('aria-label', L(k));
  b.dataset.tip = L(own ? (un ? 't_save' : 't_saved') : 't_saveas');
  b.classList.toggle('can', un);
  // it keeps the focus after a save: not disabled, but it says so and does nothing
  if (own && !un) b.setAttribute('aria-disabled', 'true');
  else b.removeAttribute('aria-disabled');
}
// Saves the user's own record in place. '' when done, else why not.
function saveNow() {
  if (chartDraft()) return L('pf_draft');
  const presets = st.presets.slice(),
    name = mine().name;
  presets[st.psel] = record(name);
  if (!store({ presets, ct: st.t })) return L('e_store');
  live({ presets, ct: st.t }, L('pf_saved', { n: name }));
  return '';
}
const say = err => ($('pserr').textContent = err);
$('psave').onclick = () => {
  if ($('psave').getAttribute('aria-disabled')) return;
  say(chartDraft() ? L('pf_draft') : mine() ? saveNow() : '');
  if (!mine() && !chartDraft()) saveAs();
};

// ---------- The dialog ----------
// One step at a time: {title, text, name (a text field and its first value), keep (the record that may keep its name),
// key (Key, Time signature, Tempo: the draft {t, csc, bpb}), ro (settings shown, not changed), ok (the button), danger,
// discard, run, after}. run(name) does it: it returns an error to show, or nothing; when it has not gone on to another
// step the dialog closes, then after() runs.
const dlg = $('pdlg');
let step = null;
function show(s) {
  step = s;
  $('pdh').textContent = s.title;
  $('pdtext').textContent = s.text || '';
  $('pdtext').hidden = !s.text;
  $('pdnamebox').hidden = s.name == null;
  $('pname').value = s.name || '';
  $('pdset').hidden = !s.key;
  $('pdro').hidden = !s.ro;
  $('pdro').textContent = s.ro || '';
  if (s.key) {
    $('pfbpm').value = st.pbpm;
    keyUi();
  }
  for (const id of ['pnerr', 'pfbpmerr', 'pderr']) err(id, '');
  $('pdok').textContent = s.ok;
  $('pdok').classList.toggle('danger', !!s.danger);
  $('pddiscard').hidden = !s.discard;
  dlg.classList.toggle('form', s.name != null);
  dlg.setAttribute('role', s.name != null ? 'dialog' : 'alertdialog');
  stopUi();
  if (!dlg.open) dlg.showModal();
  fit();
  const f = s.name != null ? $('pname') : s.danger ? $('pdcancel') : $('pdok');
  f.focus();
  if (f === $('pname')) f.select();
}
// Key, mode, time signature: the draft of a new progression.
function keyUi() {
  const d = step.key,
    pick = (id, k) => v => {
      d[k] = typeof d[k] === 'number' ? +v : v;
      keyUi();
      const again = id === 'pfbpb' && $(id).querySelector('[aria-pressed=true]');
      if (again) again.focus();
    };
  menu($('pftonic'), {
    items: Array.from({ length: 12 }, (_, t) => [t, pretty(tonicName(t, d.csc))]),
    value: d.t,
    label: L('pf_key'),
    onSelect: pick('pftonic', 't'),
  });
  menu($('pfmode'), {
    items: ['maj', 'min', 'hmin'].map(k => [k, L('key_' + k)]),
    value: d.csc,
    label: L('pf_mode'),
    onSelect: pick('pfmode', 'csc'),
  });
  seg(
    'pfbpb',
    [2, 3, 4, 6].map(n => [n, L('bpb_chip', { n })]),
    d.bpb,
    pick('pfbpb', 'bpb'),
  );
}
function err(id, text) {
  $(id).textContent = text;
  const field = { pnerr: 'pname', pfbpmerr: 'pfbpm' }[id];
  if (!field) return;
  $(field).setAttribute('aria-invalid', String(!!text));
}
function finish(s) {
  if (step !== s) return; // it went on to another step
  step = null;
  dlg.close();
  if (s.after) s.after();
}
// The name typed, checked: {name} or {err}. Names are compared whatever their case or their Unicode form, with the
// built-ins' names in every language too: two progressions never look the same in the list.
function typedName() {
  const name = $('pname').value.trim(),
    key = nameKey(name);
  if (!name) return { err: L('e_name') };
  if (taken(step.keep).includes(key)) return { err: L('e_taken', { n: name }) };
  return { name };
}
const taken = keep =>
  st.presets
    .filter((p, i) => i !== keep)
    .map(p => p.name)
    .concat(Object.values(STR).flatMap(t => BUILTIN.map(b => t['pr_' + b.id])))
    .map(nameKey);
const unused = base => freeName(base, taken());
$('pdform').onsubmit = e => {
  e.preventDefault();
  const s = step;
  if (!s) return; // already done (a second Enter)
  let name;
  if (s.name != null) {
    const r = typedName();
    err('pnerr', r.err || '');
    if (r.err) return $('pname').focus();
    name = r.name;
  }
  if (s.key) {
    const t = $('pfbpm').value.trim(),
      ok = /^\d+$/.test(t) && +t >= 40 && +t <= 220;
    err('pfbpmerr', ok ? '' : L('e_bpm'));
    if (!ok) return $('pfbpm').focus();
  }
  const bad = s.run(name);
  if (bad) return err('pderr', bad);
  finish(s);
};
$('pddiscard').onclick = () => {
  const s = step;
  if (!s) return;
  s.discard();
  finish(s);
};
const cancel = () => {
  step = null;
  dlg.close();
};
$('pdcancel').onclick = $('pdx').onclick = cancel;
dlg.addEventListener('cancel', e => {
  e.preventDefault();
  cancel();
});
// (the event comes later than close(): by then another step may be open)
dlg.addEventListener('close', () => {
  if (!dlg.open) step = null;
});
$('pname').oninput = () => err('pnerr', '');
$('pfbpm').oninput = () => err('pfbpmerr', '');
// Enter that ends a composition (Japanese, accents by dead keys) is not the form's
dlg.addEventListener('keydown', e => {
  if (e.key === 'Enter' && (e.isComposing || e.keyCode === 229)) e.preventDefault();
});
// The dialog covers Play: while something plays it has a Stop of its own.
export function stopUi() {
  const b = $('pdstop');
  b.hidden = !rt.P;
}
$('pdstop').onclick = () => {
  progStop();
  $('pdcancel').focus();
};
// A phone: the dialog fills the part of the window above the keyboard (the visual viewport).
function fit() {
  if (!dlg.open || !window.visualViewport) return;
  const v = visualViewport;
  if (v.scale > 1.01) return; // zoomed in: the page's own size stays
  dlg.style.setProperty('--vvh', v.height + 'px');
  dlg.style.setProperty('--vvt', v.offsetTop + 'px');
  // too low to keep the buttons in place: everything scrolls
  dlg.classList.toggle('low', v.height < 260);
  if (document.activeElement?.matches('#pdlg input')) document.activeElement.scrollIntoView({ block: 'nearest' });
}
if (window.visualViewport) for (const ev of ['resize', 'scroll']) visualViewport.addEventListener(ev, fit);

// ---------- What the steps do ----------
// next() replaces the chart; before that, what is not saved is saved, given up, or next() never runs.
export function guard(next) {
  if (!unsaved()) return next();
  const own = !!mine();
  show({
    title: L('pf_unsaved'),
    text: L(chartMark() === 'pr_unsaved' ? 'pf_unsaved_new' : 'pf_unsaved_t', { n: shownName() }),
    ok: L(own ? 'save' : 'pr_save'),
    discard: next,
    run: () => {
      if (chartDraft()) return L('pf_draft');
      if (!own) return void saveAs(next);
      const bad = saveNow();
      if (bad) return bad;
      next();
    },
  });
}
export function newProgression() {
  guard(() =>
    show({
      title: L('pf_new'),
      name: '',
      key: { t: st.t, csc: st.csc, bpb: st.bpb },
      ok: L('pf_create'),
      run: name => {
        const { t, csc, bpb } = step.key,
          bpm = +$('pfbpm').value,
          sc = SC[st.sc].par === csc ? st.sc : csc,
          presets = st.presets.concat([{ name, chips: [], bpb, bpm, t, sc }]),
          patch = { presets, ...loading(st.presets.length, presets), pview: 'edit' };
        if (!store(patch)) return L('e_store');
        dropDraft();
        closePanels();
        change(patch, { sel: 0, edit: -1 });
        suggestScale(sc, L('pf_created', { n: name }));
      },
      after: () => {
        const b = $('chipadd');
        b.focus({ preventScroll: true });
        b.scrollIntoView({ block: 'nearest' });
      },
    }),
  );
}
// next: what the chart is saved for (guard).
function saveAs(next) {
  if (chartDraft()) return say(L('pf_draft'));
  show({
    title: L('pf_saveas'),
    name: unused(sourceName() || L('pp_untitled')),
    ro: L('pf_keeps', { k: chartKeyName(), m: L('bpb_chip', { n: st.bpb }), b: st.pbpm }),
    ok: L('save'),
    run: name => {
      const presets = st.presets.concat([record(name)]),
        patch = { presets, psel: st.presets.length, pshared: '', ct: st.t };
      if (!store(patch)) return L('e_store');
      live(patch, L('pf_saved', { n: name }));
      if (next) next();
    },
  });
}
function rename() {
  const i = st.psel;
  show({
    title: L('pf_rename'),
    name: mine().name,
    keep: i,
    ok: L('pf_rename_ok'),
    run: name => {
      const presets = st.presets.slice();
      presets[i] = { ...presets[i], name };
      if (!store({ presets })) return L('e_store');
      live({ presets }, L('pf_renamed', { n: name }));
    },
  });
}
function clear() {
  show({
    title: L('pf_clear'),
    text: L('pf_clear_t', { n: shownName() }) + (mine() ? ' ' + L('pf_clear_own') : ''),
    ok: L('pf_clear_ok'),
    danger: true,
    run: () => {
      dropDraft();
      change({ chips: [] }, { sel: 0, edit: -1 });
    },
    after: () => $('chipadd').focus({ preventScroll: true }),
  });
}
function revert() {
  show({
    title: L('pf_revert'),
    text: L('pf_revert_t', { n: shownName() }),
    ok: L('pf_revert_ok'),
    danger: true,
    run: () => {
      const p = loading(st.psel),
        was = st.pbase;
      dropDraft();
      // a built-in: the beats per bar and the tempo it was opened with; it stays in the key it was moved to
      if (builtin()) {
        if (was && was.id === st.psel) Object.assign(p, { pbase: was, bpb: was.bpb, pbpm: was.bpm });
        delete p.ct;
      }
      change(p, { sel: 0, edit: -1 });
      suggestScale(scaleOf(st.psel));
    },
  });
}
function del() {
  const i = st.psel,
    n = mine().name;
  show({
    title: L('pf_del'),
    text: L('pf_del_t', { n }) + (unsaved() ? ' ' + L('pf_del_mod') : ''),
    ok: L('pf_del_ok'),
    danger: true,
    run: () => {
      const presets = st.presets.filter((_, k) => k !== i),
        // the saved one that takes its place in the list, else the first built-in
        v = presets.length ? Math.min(i, presets.length - 1) : 'b:' + BUILTIN[0].id,
        patch = { presets, ...loading(v, presets) };
      if (!store(patch)) return L('e_store');
      dropDraft();
      change(patch, { sel: 0, edit: -1 });
      suggestScale(scaleOf(v), L('pr_deleted', { n }));
    },
  });
}
// A shared link was opened: its progression p becomes the chart, a draft of its own until it is saved, whatever its
// name. While a question is open, it waits.
export function openDraft(p) {
  if (dlg.open) return dlg.addEventListener('close', () => setTimeout(() => openDraft(p)), { once: true });
  guard(() => {
    dropDraft();
    closePanels();
    const n = p.name || L('sh_name');
    change(
      {
        view: 'prog',
        chips: p.chips,
        t: p.t,
        csc: SC[p.sc].par,
        ct: p.t,
        bpb: p.bpb,
        pbpm: p.bpm,
        psel: null,
        pshared: n,
        chord: -1,
      },
      { sel: 0, edit: -1 },
    );
    suggestScale(p.sc, L('sh_opened', { n }));
  });
}
