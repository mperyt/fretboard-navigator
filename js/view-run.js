// Neckster: Diagonal run: run direction, run style and its option chips, and pick mode (the run start).
import { OPEN, pretty, model, startOpts, runPath } from './music.js';
import { icon } from './icons.js';
import { $, seg, menu } from './ui-kit.js';
import { st, rt } from './state.js';
import { L, H } from './i18n.js';
import { stop } from './view-scale.js';
import { set, ui } from './app.js';
export function runUi() {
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
  if (st.start >= startOpts(st).length) st.start = 0;
}
// Pick mode: the pin button (S) highlights the roots that can start the run; a click on one sets the start.
// Esc or the pin button cancels. Any other change (set()) ends it too.
export function setPick(on) {
  if (on === rt.picking) return;
  if (on) {
    stop();
  }
  rt.picking = on;
  ui();
}
$('pick').onclick = () => setPick(!rt.picking);
$('rstyle').onclick = e => {
  const b = e.target.closest('button[data-v]');
  if (b && b.parentElement === $('rstyle') && b.dataset.v !== st.rstyle) set({ rstyle: b.dataset.v });
};
