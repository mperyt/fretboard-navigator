// Neckster: MusicXML export with tablature, for Guitar Pro 7 and 8, MuseScore and TuxGuitar. Pure, no DOM.
// One guitar part with two staves: standard notation (treble clef an octave down) and a 6-line TAB staff.
// Every note carries its string and fret, so the importer keeps the fingering. The notes are eighth notes in
// 4/4 at the given tempo (a quarter note per beat), as Play plays them; the last bar is filled with rests.
import { OPEN, LET, LPC, SC, spell } from './music.js';

const xe = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
// MIDI number to MusicXML pitch, spelled with the scale's own name for that pitch class.
export function xmlPitch(midi, m) {
  const pc = midi % 12,
    name = (m.deg[pc] && m.deg[pc].name) || SHARP[pc],
    step = name[0],
    alter = (name.match(/#/g) || []).length - (name.match(/b/g) || []).length;
  return { step, alter, octave: Math.round((midi - alter - LPC[LET.indexOf(step)]) / 12) - 1 };
}
// Key signature in fifths: harmonic minor uses natural minor's, a pentatonic its parent key's.
export function keyFifths(t, sc) {
  const par = SC[sc].par,
    names = spell(t, par === 'hmin' ? 'min' : sc);
  return names.reduce((a, n) => a + (n.match(/#/g) || []).length - (n.match(/b/g) || []).length, 0);
}
const DIV = 2, // divisions per quarter note: an eighth lasts 1
  BAR = 8; // eighths in a 4/4 bar
// The rests that fill a bar from eighth position pos to its end, aligned on the beat.
function rests(pos) {
  const out = [];
  while (pos < BAR) {
    const d = pos % 2 ? 1 : pos % 4 ? 2 : pos % 8 ? 4 : 8;
    out.push(d);
    pos += d;
  }
  return out;
}
const RTYPE = { 1: 'eighth', 2: 'quarter', 4: 'half', 8: 'whole' };
// path: [[string, fret, slideInto], ...], as seqFor gives it; st: the app state (t, sc, bpm); m: model(st).
export function musicXML(path, st, m, { title = 'Neckster', software = 'Neckster' } = {}) {
  const fifths = keyFifths(st.t, st.sc),
    mode = SC[st.sc].par === 'maj' ? 'major' : 'minor',
    bpm = Math.round(st.bpm) || 72,
    bars = [];
  for (let i = 0; i < Math.max(path.length, 1); i += BAR) bars.push(path.slice(i, i + BAR).map((n, k) => [n, i + k]));
  // a slide joins two notes on the same string: start on the one before, stop on the one it slides into
  const slideTo = i => i > 0 && path[i] && path[i][2] && path[i - 1][0] === path[i][0];
  const note = ([s, f], i, staff, pos, len) => {
    const p = xmlPitch(OPEN[s] + f, m),
      tech = `<technical><string>${s + 1}</string><fret>${f}</fret></technical>`;
    let sl = '';
    if (slideTo(i)) sl += '<slide type="stop" number="1" line-type="solid"/>';
    if (slideTo(i + 1)) sl += '<slide type="start" number="1" line-type="solid"/>';
    let beam = '';
    if (staff === 1) {
      // beams in groups of four eighths (half a bar), only between notes
      const g = pos - (pos % 4),
        last = Math.min(g + 4, len) - 1;
      if (last > g) beam = `<beam number="1">${pos === g ? 'begin' : pos === last ? 'end' : 'continue'}</beam>`;
    }
    return (
      `<note><pitch><step>${p.step}</step>${p.alter ? `<alter>${p.alter}</alter>` : ''}<octave>${p.octave}</octave></pitch>` +
      `<duration>1</duration><voice>${staff === 1 ? 1 : 5}</voice><type>eighth</type>` +
      `${staff === 2 ? '<stem>none</stem>' : ''}<staff>${staff}</staff>${beam}<notations>${tech}${sl}</notations></note>`
    );
  };
  const rest = (d, staff) =>
    `<note><rest${d === BAR ? ' measure="yes"' : ''}/><duration>${d}</duration><voice>${staff === 1 ? 1 : 5}</voice>` +
    `<type>${RTYPE[d]}</type><staff>${staff}</staff></note>`;
  const staffXML = (notes, staff) =>
    notes.map(([n, i], k) => note(n, i, staff, k, notes.length)).join('') +
    rests(notes.length)
      .map(d => rest(d, staff))
      .join('');
  const tuning = OPEN.slice()
    .reverse()
    .map((midi, k) => {
      const p = xmlPitch(midi, { deg: {} });
      return `<staff-tuning line="${k + 1}"><tuning-step>${p.step}</tuning-step><tuning-octave>${p.octave}</tuning-octave></staff-tuning>`;
    })
    .join('');
  const measures = bars.map((notes, b) => {
    let h = `<measure number="${b + 1}">`;
    if (b === 0)
      h +=
        `<attributes><divisions>${DIV}</divisions><key><fifths>${fifths}</fifths><mode>${mode}</mode></key>` +
        `<time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves>` +
        `<clef number="1"><sign>G</sign><line>2</line><clef-octave-change>-1</clef-octave-change></clef>` +
        `<clef number="2"><sign>TAB</sign><line>5</line></clef>` +
        `<staff-details number="2"><staff-lines>6</staff-lines>${tuning}</staff-details></attributes>` +
        `<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit>` +
        `<per-minute>${bpm}</per-minute></metronome></direction-type><staff>1</staff><sound tempo="${bpm}"/></direction>`;
    h += staffXML(notes, 1) + `<backup><duration>${BAR}</duration></backup>` + staffXML(notes, 2);
    if (b === bars.length - 1) h += '<barline location="right"><bar-style>light-heavy</bar-style></barline>';
    return h + '</measure>';
  });
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 3.1 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">\n' +
    `<score-partwise version="3.1"><work><work-title>${xe(title)}</work-title></work>` +
    `<identification><encoding><software>${xe(software)}</software></encoding></identification>` +
    '<part-list><score-part id="P1"><part-name>Guitar</part-name>' +
    '<score-instrument id="P1-I1"><instrument-name>Acoustic Guitar (steel)</instrument-name></score-instrument>' +
    '<midi-instrument id="P1-I1"><midi-channel>1</midi-channel><midi-program>26</midi-program></midi-instrument>' +
    '</score-part></part-list>' +
    `<part id="P1">${measures.join('\n')}</part></score-partwise>\n`
  );
}
