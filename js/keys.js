// Neckster: keyboard shortcuts and their list (the ? dialog).
import { $, esc } from './ui-kit.js';
import { rt } from './state.js';
import { L } from './i18n.js';
import { setPick } from './view-run.js';
import { toggleLab } from './header.js';
import { progPhone, chartOpen, openChart } from './prog-phone.js';
// The list of shortcuts in the ? dialog.
export function keyList() {
  const kbd = k => `<kbd>${esc(k)}</kbd>`;
  $('keystab').innerHTML = [
    [kbd(L('k_space')), 'ks_play'],
    [kbd('←') + ' ' + kbd('→'), 'ks_shape'],
    [kbd('←') + ' ' + kbd('→') + ' ' + kbd(L('k_home')) + ' ' + kbd(L('k_end')), 'ks_ear'],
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
// Keyboard shortcuts. A key acts only when its control is shown (and enabled) in the current view, never while
// typing in a text field or a select, nor with Ctrl, Cmd, Alt or Meta held. On a focused button or slider, Space
// and the arrow keys keep their usual job; elsewhere (the page, the neck, the toolbar background) they are shortcuts.
// A control in a closed sheet of Progression on a phone (Fretboard) counts as shown when the sheet's button is.
const vis = el => el.getClientRects().length > 0 && !el.closest('[inert]');
const shown = el =>
  !!el && !el.disabled && (vis(el) || (!el.hidden && progPhone() && !!el.closest('.tb-sheet') && vis($('pfretbtn'))));
function openKeys() {
  const d = $('keys');
  if (!d.open) d.showModal();
}
$('keysbtn').onclick = openKeys;
$('keysclose').onclick = () => $('keys').close();
$('keys').addEventListener('click', e => {
  if (e.target === $('keys')) $('keys').close(); // a click on the backdrop
});
export function initKeys() {
  document.addEventListener('keydown', e => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    if ($('pdlg').open) return; // a question or a form: its keys are its own
    if ($('keys').open) return; // the help panel: Esc closes it (the browser does that for a modal dialog)
    if (e.key === 'Escape' && rt.picking) {
      e.preventDefault();
      setPick(false);
      return;
    }
    // the chart sheet (a phone) closes with Esc; behind it nothing acts, Play, Loop and the tempo do
    if (e.key === 'Escape' && chartOpen()) {
      e.preventDefault();
      openChart(false);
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
    else if (k === 'd' || k === 'D') {
      // D: Notes and the last numeric labels; no control to click (Labels is a menu)
      if (!shown($('labsel')) && !shown($('labsum'))) return;
      e.preventDefault();
      toggleLab();
      return;
    } else if (k === 's' || k === 'S') el = $('pick');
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
}
