// Neckster: Diagonal run: run direction, run style and its option chips, and pick mode (the run start).
import { OPEN, pretty, model, startOpts, runPath, runLeg, legSt, dualRun, suggestReturn } from './music.js';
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
  // Notes on each root's string (Octave diagonal, pentatonics): a chip in the toolbar that opens a menu. Each way has
  // its own setting (st.b3 up, st.b3dn down). In Both, two chips: the way up (#b3) and the way down (#b3d).
  const ex = a => a.map(pretty).join(' '),
    both = st.rdir === 'both',
    m = model(st);
  const b3chip = (host, dn) => {
    const cur = legSt(st, dn ? 'down' : 'up').b3,
      d = dn ? '_dn' : '_up',
      tips = {
        root: dn ? L('t_b3_root_dn', { a: ex(['A', 'G', 'E']), b: ex(['D', 'C']) }) : L('t_b3_root_up'),
        next: dn ? L('t_b3_next_dn', { a: ex(['A', 'G']), b: ex(['E', 'D', 'C']) }) : L('t_b3_next_up'),
      },
      // in Both, a choice that would not come back to the starting note is marked, and refused when picked
      fits = v => !both || dualRun(Object.assign({}, st, dn ? { b3dn: v } : { b3: v }), m).ok,
      lab = L(both ? (dn ? 'b3dn_both' : 'b3up_both') : dn ? 'b3dn' : 'b3up');
    menu(host, {
      items: ['root', 'next'].map(v => [v, L('b3_' + v + d) + (fits(v) || v === cur ? '' : ' (' + L('b3_off') + ')')]),
      value: cur,
      text: (both ? (dn ? '↓ ' : '↑ ') : '') + L('b3c_' + cur + d),
      label: lab,
      tip: (both ? lab + '. ' : L(dn ? 't_b3_dn' : 't_b3_up') + ' ') + tips[cur],
      chip: true,
      onSelect: v => {
        if (v === cur) return;
        if (!fits(v)) {
          const o = ['root', 'next'].find(x => x !== v),
            nm = L('b3c_' + v + d);
          rt.runnote = dn ? L('b3_nojoin', { s: nm, o: L('b3c_' + o + d) }) : L('b3_nojoin_up', { s: nm });
          ui();
          return;
        }
        set(dn ? { b3dn: v } : { b3: v });
      },
    });
    host.classList.toggle('dual-up', both && !dn);
    host.classList.toggle('dual-dn', both && dn);
  };
  b3chip($('b3'), st.rdir === 'down');
  b3chip($('b3d'), true);
  seg(
    'rdir',
    [
      ['up', icon('arrow_upward'), L('t_up'), L('up')],
      ['down', icon('arrow_downward'), L('t_down'), L('down')],
      ['both', icon('swap_vert'), L('t_rboth'), L('rboth')],
    ],
    st.rdir,
    v => setDir(v),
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
// A new run direction. Up and Down: the start is the note the run shown ended on (its high end coming from
// Both). Both: from Up the start stays (the low end); from Down the low end is where that run ended. The first time
// Both is chosen, the other way's fingering is the valid one that repeats the fewest notes of the kept way.
function setDir(v) {
  if (v === st.rdir) return;
  const m = model(st),
    nx = Object.assign({}, st, { rdir: v }),
    from = st.rdir,
    r = from === 'both' ? runLeg(st, m, 'up') : runPath(st, m),
    e = r[r.length - 1],
    p = { rdir: v },
    low = (from === 'up' && v === 'both') || (from === 'both' && v === 'up'); // the low end stays: same start
  if (e && !low) {
    const so = startOpts(nx),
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
    p.start = Math.max(0, i);
  }
  if (v === 'both' && st.b3dn == null) {
    const t = Object.assign(nx, p);
    if (from === 'down') {
      // keep the way down as it was (it followed st.b3) and find a way up for it
      t.b3dn = st.b3;
      const ups = ['root', 'next'].filter(k => dualRun(Object.assign({}, t, { b3: k }), m).ok),
        rep = k => {
          const d = dualRun(Object.assign({}, t, { b3: k }), m),
            D = new Set(d.down.slice(1, -1).map(n => n[0] + '-' + n[1]));
          return d.up.slice(1, -1).filter(n => D.has(n[0] + '-' + n[1])).length;
        };
      p.b3dn = st.b3;
      if (ups.length) p.b3 = ups.reduce((b, k) => (rep(k) < rep(b) ? k : b), ups.includes(st.b3) ? st.b3 : ups[0]);
    } else {
      t.b3dn = null;
      p.b3dn = suggestReturn(t, m) ?? st.b3;
    }
  }
  set(p);
}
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
