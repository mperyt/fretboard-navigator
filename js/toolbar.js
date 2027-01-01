// Neckster: the toolbar above the neck (what I use while playing): which controls show, their states and
// tooltips, and the Play, Loop and tempo controls.
import { model } from './music.js';
import { icon } from './icons.js';
import { $, menu } from './ui-kit.js';
import { st, save, rt } from './state.js';
import { L } from './i18n.js';
import { boxSw } from './box.js';
import { keyList } from './keys.js';
import { play } from './view-scale.js';
import { progPlay, idleText } from './prog-play.js';
import { markStrip, look } from './view-prog.js';
import { flowRoute } from './neck.js';
import { draw } from './app.js';
import { wideNow } from './pan.js';
import { stopUi } from './prog-files.js';
import { pickChord } from './header.js';
export // The toolbar's Play button: play_arrow, or stop while something plays in this view.
function syncPlay() {
  const b = $('play'),
    on = st.view === 'prog' ? !!rt.P : rt.playing,
    k = on ? 'stop' : 'play';
  if (b.dataset.state !== k) {
    b.innerHTML = icon(on ? 'stop' : 'play_arrow');
    b.dataset.state = k;
  }
  b.disabled = st.view === 'prog' && !rt.PROG; // an empty chart
  b.setAttribute('aria-label', L(k));
  b.dataset.tip = L('kt', { t: L(k), k: L('k_space') });
  stopUi();
}
export // The toolbar above the neck: each control shows only in the views named in its data-for; data-mapbox controls
// (Neck map playback) need the box on in Neck map, data-boxon ones (shape navigation) need the box on. A group
// with nothing shown is hidden, so the dividers stay between visible groups only. data-free controls (notes per
// string) show only with the Free run style, data-oct ones (notes on each root's string) only with the Octave
// diagonal style in a pentatonic scale, the only runs they change; data-both ones (the way down's chip) only in Both.
function toolbar(bon) {
  const tb = $('tbar');
  tb.querySelectorAll('[data-for]').forEach(el => {
    el.hidden =
      !el.dataset.for.split(' ').includes(st.view) ||
      ('mapbox' in el.dataset && st.view === 'map' && !st.mbox) ||
      ('boxon' in el.dataset && !bon) ||
      ('free' in el.dataset && st.rstyle !== 'free') ||
      ('oct' in el.dataset && (st.rstyle !== 'oct' || model(st).s.idx.length === 7)) ||
      ('triad' in el.dataset && st.pvoice !== 'triad') ||
      ('flow' in el.dataset && !startMenu()) ||
      ('both' in el.dataset && st.rdir !== 'both') ||
      ('wide' in el.dataset && (!wideNow('route') || (el.id === 'rhome' && rt.picking))) ||
      ('chord' in el.dataset && st.chord < 0);
  });
  tb.querySelectorAll('.tb-g').forEach(g => (g.hidden = ![...g.querySelectorAll('[data-for]')].some(el => !el.hidden)));
  // on a phone the playback group and the tempo sit in a bar at the bottom of the window, when they show
  const dock = [...$('tbdock').children].some(g => !g.hidden);
  $('tbdock').classList.toggle('empty', !dock);
  document.documentElement.classList.toggle('docked', dock);
  document.documentElement.dataset.view = st.view;
  chordMenu();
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
  for (const [id, k] of [
    ['pfretbtn', 'fb_btn'],
    ['psoundbtn', 'snd_btn'],
  ]) {
    $(id).setAttribute('aria-label', L(k));
    $(id).dataset.tip = L('t_' + k);
  }
  tog('pick', rt.picking, 'pick', 'S');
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
  keyList();
}
// Smooth transitions: the grip the route starts on, a menu of the first chord's grips, lowest first (in the box when it
// is on). A tap on the neck chooses it too (js/neck.js). False when there is no route: the menu is hidden.
function startMenu() {
  const R = flowRoute(st);
  if (!R || R.first < 0) return false;
  const on = R.grips[R.first].tab,
    mine = R.starts.some(g => g.tab === st.pstart),
    item = g => L('fl_item', { g: g.tab, a: g.pos });
  menu($('pstart'), {
    items: [['', L('fl_auto')]].concat(R.starts.map(g => [g.tab, item(g)])),
    value: mine ? st.pstart : '',
    text: L('fl_start_is', { c: rt.PROG.events[R.first].c.sym, g: on }),
    short: L('fl_start_s', { g: on }),
    label: L('fl_start'),
    name: L('fl_start_is', { c: rt.PROG.events[R.first].c.sym, g: on }) + (mine ? '' : ` (${L('fl_auto')})`),
    help: L('fl_help'),
    tip: L('t_fl_start'),
    chip: true,
    onSelect: v => look({ pstart: v }),
  });
  return true;
}
// Neck map on a phone: the chords in the key as a menu in the toolbar (the list under the neck is out of sight), and
// a button to clear the chord. The same choice as Chords in the key: it sounds the chord, as a tap there does.
function chordMenu() {
  if (st.view !== 'map') return;
  const m = model(st),
    c = st.chord >= 0 ? m.chords[st.chord] : null;
  menu($('chordsel'), {
    items: [[-1, L('none')]].concat(m.chords.map((ch, i) => [i, `${ch.name}  ${ch.rn}`])),
    value: String(st.chord),
    label: L('chords_h'),
    text: c ? L('chord_is', { c: c.name }) : L('chords_btn'),
    tip: L('t_chordsel'),
    chip: true,
    onSelect: v => pickChord(+v),
  });
  $('chordx').setAttribute('aria-label', L('chord_clear'));
  $('chordx').dataset.tip = L('chord_clear');
}
$('chordx').onclick = () => {
  pickChord(-1);
  $('chordsel').querySelector('button').focus();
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
  if (!rt.P) $('pstat').textContent = idleText();
  toolbar(boxSw());
  // what follows the last chord (the strip's next chord, the neck's dashed rings) depends on the loop
  if (st.view === 'prog') {
    markStrip();
    draw();
  }
};
