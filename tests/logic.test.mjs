// Logic tests: run with `npm test` (Node only, no browser needed).
// They import the music model (js/music.js) and the text tables (js/strings.js) and check
// scales, chords, run paths and that both languages have every text.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../js/music.js';
import { STR } from '../js/strings.js';
import { musicXML, xmlPitch, keyFifths } from '../js/musicxml.js';

const plain = x => JSON.parse(JSON.stringify(x)); // plain arrays and objects, for deepEqual

const OPEN = [64, 59, 55, 50, 45, 40]; // string index 0 = high e ... 5 = low E
const NM = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const SN = ['e', 'B', 'G', 'D', 'A', 'E'];
const fmt = p => p.map(n => SN[n[0]] + n[1]).join(' ');
const st = o =>
  Object.assign({ t: 9, sc: 'maj', start: 0, rstyle: 'oct', rdir: 'up', b3: 'root', nps: 'auto', view: 'run' }, o);
const run = o => {
  const s = st(o);
  return F.runPath(s, F.model(s));
};

test('spelling: A major and keys that need flats or sharps', () => {
  assert.deepEqual(plain(F.spell(9, 'maj')), ['A', 'B', 'C#', 'D', 'E', 'F#', 'G#']);
  assert.deepEqual(plain(F.spell(8, 'maj')), ['Ab', 'Bb', 'C', 'Db', 'Eb', 'F', 'G']);
  assert.deepEqual(plain(F.spell(8, 'min')), ['G#', 'A#', 'B', 'C#', 'D#', 'E', 'F#']);
});

test('tonic names: one name per button, the first note of the note line, for every scale and tonic', () => {
  for (const sc of Object.keys(F.SC))
    for (let t = 0; t < 12; t++) {
      const m = F.model(st({ t, sc })),
        name = F.tonicName(t, sc);
      assert.equal(name, m.names[m.s.idx[0]], `${sc} ${t}: button = first note of the note line`);
      assert.ok(F.TON[t].includes(name), `${sc} ${t}: ${name} is a spelling of the tonic`);
      for (const i of m.s.idx) {
        const n = m.names[i],
          double = /##|bb/.test(n);
        // Only the raised 7th of harmonic minor may need one, where it keeps the natural minor tonic.
        const allowed = sc === 'hmin' && i === 6 && F.TON[t].length > 1;
        assert.ok(!double || allowed, `${sc} ${t}: ${n} has a double sharp or flat`);
      }
    }
});

test('tonic names: harmonic minor keeps the natural minor tonic (G♯ with F𝄪)', () => {
  for (let t = 0; t < 12; t++) assert.equal(F.tonicName(t, 'hmin'), F.tonicName(t, 'min'), `tonic ${t}`);
  assert.deepEqual(plain(F.spell(8, 'hmin')), ['G#', 'A#', 'B', 'C#', 'D#', 'E', 'F##']);
  F.setNoteNames('abc');
  assert.equal(F.pretty('F##'), 'F𝄪');
});

test('tonic names: ties go to the first spelling in TON (F♯ major, E♭ minor)', () => {
  const names = sc => [1, 3, 6, 8, 10].map(t => F.tonicName(t, sc)).join(' ');
  assert.equal(names('maj'), 'Db Eb F# Ab Bb');
  assert.equal(names('Mpent'), 'Db Eb F# Ab Bb');
  assert.equal(names('min'), 'C# Eb F# G# Bb');
  assert.equal(names('mpent'), 'C# Eb F# G# Bb');
  assert.equal(names('hmin'), 'C# Eb F# G# Bb');
});

test('chords in A major', () => {
  const names = F.model(st({})).chords.map(c => c.name);
  assert.deepEqual(plain(names), ['A', 'Bm', 'C♯m', 'D', 'E', 'F♯m', 'G♯°']);
});

test('chord parser and chart parser', () => {
  assert.deepEqual(plain(F.parseChord('D/F#').notes), ['D', 'F♯', 'A']);
  assert.equal(F.parseChord('Xyz'), null);
  const p = F.parseChart('A | E | F#m | C#m | D | A | D | E', 4);
  assert.equal(p.events.length, 8);
  assert.equal(p.total, 32);
  const q = F.parseChart('A E | F#m . . C#m | D', 4);
  assert.deepEqual(plain(q.events.map(e => [e.c.sym, e.start, e.beats])), [
    ['A', 0, 2],
    ['E', 2, 2],
    ['F♯m', 4, 3],
    ['C♯m', 7, 1],
    ['D', 8, 4],
  ]);
  assert.equal(F.parseChart('', 4).err, 'e_empty');
  assert.equal(F.parseChart('. A', 4).err, 'e_hold');
  assert.equal(F.parseChart('A | Hm', 4).err, 'e_bad');
});

test('chips: Roman numerals follow the tonic and the scale', () => {
  const ev = (chips, t, sc) => plain(F.chipEvents(chips, t, sc, 4).events.map(e => e.c.rn + ' ' + e.c.sym));
  const iiVI = F.BUILTIN.find(b => b.id === 'iiVI').chips;
  assert.deepEqual(ev(iiVI, 0, 'maj'), ['ii7 Dm7', 'V7 G7', 'Imaj7 Cmaj7']);
  assert.deepEqual(ev(iiVI, 2, 'maj'), ['ii7 Em7', 'V7 A7', 'Imaj7 Dmaj7'], 'transposed by the tonic');
  assert.deepEqual(ev(iiVI, 9, 'hmin'), ['iiø7 Bm7♭5', 'V7 E7', 'i(maj7) Am(maj7)']);
  const tri = [0, 1, 2, 3, 4, 5, 6].map(d => ({ d, a: 0, q: 'tri', b: 4 }));
  assert.deepEqual(plain(F.chipEvents(tri, 9, 'min', 4).events.map(e => e.c.rn)), [
    'i',
    'ii°',
    'III',
    'iv',
    'v',
    'VI',
    'VII',
  ]);
  assert.deepEqual(
    ev(
      [
        { d: 6, a: -1, q: '', b: 4 },
        { d: 1, a: 0, q: '7', b: 2 },
      ],
      0,
      'maj',
    ),
    ['♭VII B♭', 'II7 D7'],
    'chromatic chips',
  );
  const blues = F.chipEvents(F.BUILTIN.find(b => b.id === 'blues').chips, 7, 'maj', 4);
  assert.equal(blues.bars, 12);
  assert.deepEqual(plain(blues.events.map(e => e.c.sym)).join(' '), 'G7 G7 G7 G7 C7 C7 G7 G7 D7 C7 G7 D7');
  const p = F.chipEvents(
    [
      { d: 0, a: 0, q: 'tri', b: 2 },
      { d: 4, a: 0, q: 'tri', b: 6 },
    ],
    0,
    'maj',
    4,
  );
  assert.deepEqual(plain(p.events.map(e => [e.start, e.beats, e.bar])), [
    [0, 2, 0],
    [2, 6, 0],
  ]);
  assert.equal(p.total, 8);
  assert.equal(F.chipEvents([], 0, 'maj', 4).err, 'e_empty');
});

test('chips: typed charts turn into chips and back', () => {
  const c = F.chartChips('A | E | F#m | C#m | D | A | D | E', 4, 9, 'maj');
  assert.deepEqual(plain(c.map(x => [x.d, x.a, x.q, x.b])).slice(0, 4), [
    [0, 0, 'tri', 4],
    [4, 0, 'tri', 4],
    [5, 0, 'tri', 4],
    [2, 0, 'tri', 4],
  ]);
  assert.equal(F.chipsChart(c, 9, 'maj', 4), 'A | E | F#m | C#m | D | A | D | E');
  const d = F.chartChips('Bb E7 | Fm7 . . G | Cmaj7', 4, 0, 'maj');
  assert.deepEqual(plain(d.map(x => [x.d, x.a, x.q, x.b])), [
    [6, -1, '', 2],
    [2, 0, '7', 2],
    [3, 0, 'm7', 3],
    [4, 0, 'tri', 1],
    [0, 0, '7th', 4],
  ]);
  assert.equal(F.chipsChart(d, 0, 'maj', 4), 'Bb E7 | Fm7 . . G | Cmaj7');
  assert.equal(F.chartChips('A | Hm', 4, 9, 'maj'), null);
});

test('chips: chart text keeps short bars (dots count beats, | closes a short bar)', () => {
  const beats = (text, bpb) => plain(F.parseChart(text, bpb).events.map(e => [e.c.sym, e.beats]));
  for (const bpb of [2, 3, 4, 6]) {
    assert.deepEqual(beats('A', bpb), [['A', bpb]], `a lone chord fills the bar in ${bpb}/4`);
    assert.deepEqual(beats('A |', bpb), [['A', 1]], `a closed lone chord is one beat in ${bpb}/4`);
    assert.deepEqual(beats('A .', bpb), [['A', 2]], `dots count beats in ${bpb}/4`);
  }
  assert.deepEqual(beats('C G', 4), [
    ['C', 2],
    ['G', 2],
  ]);
  assert.deepEqual(beats('C G |', 4), [
    ['C', 1],
    ['G', 1],
  ]);
  // R1-R3 of the QA report, in each meter: generated text, plus spaces, reads back to the same beats.
  const chip = (d, b, q = 'tri') => ({ d, a: 0, q, b });
  const cases = [
    [9, [chip(0, 1)]], // R1: A major, one A of one beat
    [0, [chip(4, 1, '7'), { d: 6, a: -1, q: '', b: 2 }, chip(0, 2), chip(3, 4)]], // R2: G7 Bb C F, 1+2+2+4
    [0, [chip(0, 4)]], // R3: one full bar of C
    [0, [chip(0, 2)]],
    [0, [chip(0, 1), chip(4, 1)]],
    [0, [chip(0, 3), chip(4, 1), chip(5, 5), chip(3, 6), chip(1, 2)]],
  ];
  for (const bpb of [2, 3, 4, 6])
    for (const [t, chips] of cases) {
      const text = F.chipsChart(chips, t, 'maj', bpb);
      for (const v of [text, text + ' ', ' ' + text.replace(/ /g, '  ') + '\n']) {
        const back = F.chartChips(v, bpb, t, 'maj');
        assert.deepEqual(
          plain(back.map(c => c.b)),
          chips.map(c => c.b),
          `${bpb}/4: "${v}" keeps the beats ${chips.map(c => c.b).join('+')}`,
        );
      }
    }
  assert.equal(F.chipsChart([chip(0, 1)], 9, 'maj', 4), 'A |');
  assert.equal(F.chipsChart([chip(0, 2)], 0, 'maj', 4), 'C .');
  assert.equal(
    F.chipsChart([chip(4, 1, '7'), { d: 6, a: -1, q: '', b: 2 }, chip(0, 2), chip(3, 4)], 0, 'maj', 4),
    'G7 Bb . C | . F . . | .',
  );
  assert.equal(F.chipsChart([chip(0, 1), chip(4, 1)], 0, 'maj', 4), 'C G |');
});

// Chords as sounds: root, quality and beats.
const heard = (chips, t, sc) => F.chipEvents(chips, t, sc, 4).events.map(e => [e.c.root, e.c.q, e.beats].join(':'));
const syms = (chips, t, sc) => F.chipEvents(chips, t, sc, 4).events.map(e => e.c.sym);
const preset = id => F.BUILTIN.find(b => b.id === id);

test('chips: the built-in presets in A and B♭, read in their own key', () => {
  const row = (id, t = 9) => [...new Set(syms(preset(id).chips, t, preset(id).sc))].join(' ');
  assert.equal(row('iiVI'), 'Bm7 E7 Amaj7');
  assert.equal(row('IVviIV'), 'A E F♯m D');
  assert.equal(row('IviiiV'), 'A F♯m Bm E');
  assert.equal(row('blues'), 'A7 D7 E7');
  assert.equal(row('iiVi'), 'Bm7♭5 E7 Am7');
  assert.equal(row('mblues'), 'Am7 Dm7 Em7');
  assert.equal(row('IVviIV', 10), 'B♭ F Gm E♭');
  assert.deepEqual(
    [8, 11].map(i => F.chipEvents(preset('blues').chips, 10, 'maj', 4).events[i].c.notes.join(' ')),
    ['F A C E♭', 'F A C E♭'],
  );
  assert.ok(preset('blues').chips.every(c => c.q === '7'));
});

test('reharmonise: own chords follow the scale; chromatic ones stay, or fit when asked', () => {
  const to = (id, sc, fit) =>
    [...new Set(syms(F.reharmonise(preset(id).chips, preset(id).sc, sc, fit), 9, sc))].join(' ');
  assert.equal(to('IVviIV', 'min'), 'Am Em F Dm');
  assert.equal(to('IVviIV', 'hmin'), 'Am E F Dm');
  assert.equal(to('iiVi', 'hmin'), 'Bm7♭5 E7 Am(maj7)');
  assert.equal(to('iiVi', 'maj'), 'Bm7 E7 Amaj7');
  assert.equal(to('blues', 'min'), 'A7 D7 E7', 'borrowed chords kept');
  assert.equal(to('blues', 'min', true), 'Am7 Dm7 Em7');
  // a pinned F♯m keeps its root and its spelling
  const pin = F.reharmonise([{ d: 5, a: 0, q: 'm', b: 4 }], 'maj', 'min', false);
  assert.deepEqual(syms(pin, 9, 'min'), ['F♯m']);
  assert.deepEqual(plain(pin), [{ d: 5, a: 1, q: 'm', b: 4 }]);
  // every chromatic chord keeps its sound, between any two key scales
  for (const from of ['maj', 'min', 'hmin'])
    for (const k of ['maj', 'min', 'hmin'])
      for (let d = 0; d < 7; d++)
        for (const a of [-1, 0, 1]) {
          const c = [{ d, a, q: 'm7', b: 3 }];
          assert.deepEqual(heard(F.reharmonise(c, from, k, false), 9, k), heard(c, 9, from), `${from} ${k} ${d} ${a}`);
        }
});

test('a typed chart is named in the key that owns more of its chords; its chords never change', () => {
  const key = (txt, csc, sc) => F.typedKey(F.parseChart(txt, 4).events, 9, csc, sc);
  assert.equal(key('Am | F | C | G', 'maj', 'min'), 'min');
  assert.equal(key('A7 | D7 | E7', 'maj', 'mpent'), 'maj');
  assert.equal(key('A | E | F#m', 'maj', 'mpent'), 'maj');
  assert.equal(key('C#7 | Eb7', 'maj', 'min'), 'maj', 'a tie keeps the key');
});

test('Progression spells the practised scale from the chart: A♭ minor pentatonic over an A♭ blues', () => {
  const s = { t: 8, sc: 'mpent', csc: 'maj', chips: preset('blues').chips, view: 'prog' },
    m = F.model(s),
    ab7 = F.chipChord(s.chips[0], 8, 'maj');
  assert.deepEqual(plain(m.s.idx.map(i => m.names[i])), ['Ab', 'Cb', 'Db', 'Eb', 'Gb']);
  assert.equal(F.ivLabel(11, m, ab7, ab7), 'b3', 'the blue note over A♭7');
  assert.equal(F.model({ ...s, view: 'map' }).names[0], 'G#', 'other views spell the scale alone');
  // the parent key names every tonic as its pentatonic does
  for (let t = 0; t < 12; t++)
    for (const k of Object.keys(F.SC)) assert.equal(F.tonicName(t, k), F.tonicName(t, F.SC[k].par), `${t} ${k}`);
});

// Slides: where the note is marked ~ (dashed line on the neck).
const slides = p => p.map(n => SN[n[0]] + n[1] + (n[2] ? '~' : '')).join(' ');

test('slides: the layout slides into each root, and a shift along one string is a slide', () => {
  // the top string of the last octave holds 5 notes: F to G# (3 frets) needs a shift
  assert.equal(
    slides(run({ sc: 'hmin' })),
    'E5 E7 E8 A5 A7 A8 D6 D7~ D9 D10 G7 G9 G10 B9 B10~ B12 B13 e10 e12 e13 e16~ e17~',
  );
  assert.equal(slides(run({ t: 7, sc: 'mpent' })), 'E3 E6 A3 A5 D3 D5~ D8 G5 G7 B6 B8~ B11 e8 e10 e13~ e15~');
  assert.equal(
    slides(run({ sc: 'mpent', b3: 'next', rdir: 'down' })),
    'e17 e15 e12~ B15 B13 G14 G12 D14 D12 D10~ A12 A10 E12 E10 E8 E5~',
  );
  // three notes a string within 5 frets: no slide
  assert.equal(
    slides(run({ sc: 'maj' }))
      .split(' ')
      .slice(0, 6)
      .join(' '),
    'E5 E7 E9 A5 A7 A9',
  );
});

test('slides: every run, a slide stays on one string and no hand span is wider than 5 frets', () => {
  for (const sc of SCALES)
    for (let t = 0; t < 12; t++)
      for (const rdir of ['up', 'down'])
        for (const rstyle of ['oct', 'free'])
          for (const b3 of ['root', 'next']) {
            const s = st({ t, sc, rdir, rstyle, b3 }),
              p = F.runPath(s, F.model(s)),
              what = `${NM[t]} ${sc} ${rdir} ${rstyle} ${b3}: ${slides(p)}`;
            let lo = Infinity,
              hi = -Infinity;
            p.forEach((n, i) => {
              if (n[2]) assert.ok(i > 0 && p[i - 1][0] === n[0], `slide across strings, ${what}`);
              if (n[1] === 0) return;
              if (n[2] || (i > 0 && p[i - 1][0] !== n[0] && Math.max(hi, n[1]) - Math.min(lo, n[1]) > F.HAND))
                lo = hi = n[1];
              lo = Math.min(lo, n[1]);
              hi = Math.max(hi, n[1]);
              assert.ok(hi - lo <= F.HAND, `hand span over 5 frets without a slide at ${SN[n[0]]}${n[1]}, ${what}`);
            });
          }
});

// Every scale the app defines (SC in index.html), so a new scale is checked without editing this file.
const SCALES = Object.keys(F.SC);

test('every run goes from tonic to tonic: all scales, keys, directions, styles, starts and options', () => {
  assert.ok(SCALES.length >= 5, 'scale table SC not exported by index.html');
  for (const sc of SCALES)
    for (let t = 0; t < 12; t++)
      for (const rdir of ['up', 'down']) {
        const starts = F.startOpts(st({ t, sc, rdir })).length;
        assert.ok(starts > 0, `${NM[t]} ${sc} ${rdir}: no start position`);
        for (const rstyle of ['oct', 'free'])
          for (let start = 0; start < starts; start++)
            for (const b3 of ['root', 'next'])
              for (const nps of ['auto', '3', '4']) {
                const what = `${NM[t]} ${sc} ${rdir} ${rstyle}, start ${start}, b3 ${b3}, nps ${nps}`;
                const s = st({ t, sc, rdir, rstyle, start, b3, nps }),
                  mo = F.model(s),
                  p = F.runPath(s, mo);
                assert.ok(p.length > 1, `${what}: run is empty or a single note`);
                const pcs = p.map(n => (OPEN[n[0]] + n[1]) % 12);
                assert.equal(pcs[0], t, `${what}: starts on tonic`);
                assert.equal(pcs[pcs.length - 1], t, `${what}: ends on tonic`);
                for (const pc of pcs) assert.ok(pc in mo.deg, `${what}: note ${NM[pc]} not in scale`);
                for (let i = 1; i < p.length; i++) {
                  const a = OPEN[p[i - 1][0]] + p[i - 1][1],
                    b = OPEN[p[i][0]] + p[i][1];
                  assert.ok(rdir === 'up' ? b > a : b < a, `${what}: pitch moves the wrong way at note ${i + 1}`);
                }
              }
      }
});

test('English and French text tables have the same keys, and every scale has its names', () => {
  const en = Object.keys(STR.en),
    fr = Object.keys(STR.fr);
  assert.deepEqual(
    en.filter(k => !(k in STR.fr)),
    [],
    'keys missing in French',
  );
  assert.deepEqual(
    fr.filter(k => !(k in STR.en)),
    [],
    'keys missing in English',
  );
  for (const sc of SCALES)
    for (const pre of ['sc_', 'scl_', 'scs_'])
      for (const lang of ['en', 'fr']) assert.ok(STR[lang][pre + sc], `${lang}: no ${pre + sc} for scale ${sc}`);
});

const win = (t, sc) => plain(F.cagedWindows(t, sc).map(w => `${w.shape}${w.pat} ${w.lo}-${w.hi}`));

test('CAGED shapes: the fret windows for C major and for A minor, lowest first', () => {
  const C = ['C3 0-3', 'A4 2-5', 'G5 5-8', 'E1 7-10', 'D2 9-13', 'C3 12-15', 'A4 14-17', 'G5 17-20', 'E1 19-22'];
  assert.deepEqual(win(0, 'maj'), C);
  assert.deepEqual(win(0, 'Mpent'), C);
  const A = ['A4 0-3', 'G5 2-5', 'E1 5-8', 'D2 7-10', 'C3 9-13', 'A4 12-15', 'G5 14-17', 'E1 17-20', 'D2 19-22'];
  for (const sc of ['min', 'hmin', 'mpent']) assert.deepEqual(win(9, sc), A);
  // another tonic moves every window by its distance from C (or from A), keeping those on frets 0..22; a window
  // that starts behind the nut is cut at fret 0 (E major: the E shape at frets -1 to 2 becomes 0 to 2)
  assert.deepEqual(win(4, 'maj').slice(0, 4), ['E1 0-2', 'D2 1-5', 'C3 4-7', 'A4 6-9']);
  assert.deepEqual(win(9, 'maj').slice(0, 3), ['A4 0-2', 'G5 2-5', 'E1 4-7']);
  for (let t = 0; t < 12; t++)
    for (const sc of Object.keys(F.SC)) {
      const w = F.cagedWindows(t, sc);
      assert.ok(w.every(x => x.lo >= 0 && x.hi <= F.FMAX));
      assert.deepEqual(new Set(w.map(x => x.shape)).size, 5, `${t} ${sc}: all five shapes`);
      // every scale note on the open strings and fret 1 is in a shape
      const s = st({ t, sc, view: 'map' }),
        m = F.model(s),
        boxed = new Set(w.flatMap(x => F.boxNotes(s, m, x).map(n => n[0] + '-' + n[1])));
      for (let str = 0; str < 6; str++)
        for (const f of [0, 1])
          if (F.visible(s, m, str, f)) assert.ok(boxed.has(str + '-' + f), `${t} ${sc}: string ${str + 1} fret ${f}`);
    }
});

test('CAGED shapes: in every window of C major pentatonic and A minor pentatonic, each string has two notes', () => {
  for (const [t, sc] of [
    [0, 'Mpent'],
    [9, 'mpent'],
  ]) {
    const s = st({ t, sc, view: 'map', mbox: true }),
      m = F.model(s);
    F.cagedWindows(t, sc).forEach(w => {
      const n = F.boxNotes(s, m, w);
      for (let str = 0; str < 6; str++)
        assert.equal(n.filter(x => x[0] === str).length, 2, `${sc} ${w.shape} ${w.lo}-${w.hi} string ${str + 1}`);
    });
  }
});

test('Neck map with the box on plays the notes of the chosen shape, low to high; with the box off, nothing', () => {
  const s = st({ t: 0, sc: 'Mpent', view: 'map', mbox: true, cg: 3, dir: 'up' }),
    seq = F.seqFor(s, F.model(s));
  assert.equal(fmt(seq), 'E8 E10 A7 A10 D7 D10 G7 G9 B8 B10 e8 e10');
  assert.deepEqual(F.seqFor(Object.assign({}, s, { mbox: false }), F.model(s)), []);
});

test('Diagonal run: the box may only show shapes that overlap the run, and moves to the nearest one', () => {
  for (let t = 0; t < 12; t++)
    for (const sc of Object.keys(F.SC))
      for (const rdir of ['up', 'down'])
        for (const rstyle of ['oct', 'free']) {
          const s = st({ t, sc, view: 'run', rdir, rstyle }),
            m = F.model(s),
            w = F.cagedWindows(t, sc),
            r = F.runPath(s, m),
            lo = Math.min(...r.map(n => n[1])),
            hi = Math.max(...r.map(n => n[1])),
            ok = F.boxAllowed(s, m);
          assert.ok(ok.length > 0, `${t} ${sc} ${rdir} ${rstyle}: some shape overlaps the run`);
          w.forEach((x, i) => assert.equal(ok.includes(i), x.lo <= hi && x.hi >= lo));
          for (let cg = 0; cg < w.length; cg++) {
            const f = F.boxFit(Object.assign({}, s, { cg }), m);
            assert.ok(ok.includes(f));
            if (ok.includes(cg)) assert.equal(f, cg, 'an allowed shape stays');
            else if (ok.some(j => w[j].shape === w[cg].shape))
              assert.equal(w[f].shape, w[cg].shape, 'the same shape letter when it can');
          }
        }
  // Neck map allows every shape
  const s = st({ t: 9, sc: 'maj', view: 'map' });
  assert.equal(F.boxAllowed(s, F.model(s)).length, F.cagedWindows(9, 'maj').length);
  // A major octave diagonal up from the first start covers frets 5 to 17: every shape from G 2-5 to E 16-19 overlaps
  // it, and the D shape at 18-22 moves down to the D shape at 6-10
  const a = st({ t: 9, sc: 'maj', view: 'run' }),
    am = F.model(a),
    win = i => F.cagedWindows(9, 'maj').map(x => x.shape + x.lo + '-' + x.hi)[i];
  assert.deepEqual(F.boxAllowed(a, am).map(win), ['G2-5', 'E4-7', 'D6-10', 'C9-12', 'A11-14', 'G14-17', 'E16-19']);
  assert.equal(win(8), 'D18-22');
  assert.equal(win(F.boxFit(Object.assign({}, a, { cg: 8 }), am)), 'D6-10');
});

// ---- Chords on the neck (Progression) ----
const pcName = pc => NM[pc];
const chord = s => F.parseChord(s);
const voice = n => fmt(n.slice().sort((a, b) => b[0] - a[0]));

test('guide tones: the 3rd and the 7th of a chord, the 3rd only in a triad, none in a sus chord', () => {
  const g = s => F.guideTones(chord(s)).map(x => x.k + pcName(x.pc));
  assert.deepEqual(g('Dm7'), ['3F', '7C']);
  assert.deepEqual(g('G7'), ['3B', '7F']);
  assert.deepEqual(g('Cmaj7'), ['3E', '7B']);
  assert.deepEqual(g('C'), ['3E']);
  assert.deepEqual(g('Bdim7'), ['3D', '7G#']);
  assert.deepEqual(g('Am6'), ['3C'], 'the 6th is not a 7th');
  assert.deepEqual(g('Csus4'), []);
  assert.deepEqual(g('C/B'), ['3E'], 'a slash bass is not a chord tone');
});

test('CAGED voicings: the movable chord shapes, every octave that fits', () => {
  const v = s => F.cagedVoicings(chord(s)).map(x => x.shape + ' ' + voice(x.n));
  assert.deepEqual(v('F').slice(0, 2), ['E E1 A3 D3 G2 B1 e1', 'E E13 A15 D15 G14 B13 e13']);
  assert.ok(v('Am').includes('A A0 D2 G2 B1 e0'), 'the open A minor chord');
  assert.ok(v('Am').includes('C A12 D10 G9 B10'), 'the C-form A minor');
  assert.ok(v('C').includes('C A3 D2 G0 B1 e0'), 'the open C chord');
  assert.ok(v('G').includes('G E3 A2 D0 G0 B0 e3'), 'the open G chord');
  assert.ok(v('D').includes('D D0 G2 B3 e2'), 'the open D chord');
  // seventh chords: E-form and A-form only
  assert.deepEqual([...new Set(F.cagedVoicings(chord('G7')).map(x => x.shape))], ['E', 'A']);
  assert.ok(v('Bm7b5').includes('A A2 D3 G2 B3'));
  assert.deepEqual(F.cagedVoicings(chord('C9')), [], 'no CAGED shape for a ninth chord');
  // every voicing plays only chord tones, on frets 0..22
  for (const s of ['C', 'Dm', 'E7', 'Fmaj7', 'Gm7', 'Bm7b5', 'C#dim7'])
    for (const x of F.cagedVoicings(chord(s)))
      for (const [st, f] of x.n) {
        assert.ok(f >= 0 && f <= 22);
        assert.ok(chord(s).pcs.includes((OPEN[st] + f) % 12), s + ' ' + x.shape);
      }
});

test('CAGED voicings of suspended chords: root, 4th or 2nd, 5th, no 3rd, in every key', () => {
  // a grip as it is written, string 6 to string 1
  const tab = x => [5, 4, 3, 2, 1, 0].map(s => x.n.find(n => n[0] === s)?.[1] ?? 'x').join(' '),
    v = s => F.cagedVoicings(chord(s)).map(x => x.shape + ' ' + tab(x));
  // Maciej's bar 14, open and movable: Esus4 to E7
  assert.ok(v('Esus4').includes('E 0 2 2 2 0 0'));
  assert.ok(v('E7').includes('E 0 2 0 1 0 0'));
  assert.ok(v('Esus4').includes('A x 7 9 9 10 7'));
  assert.ok(v('E7').includes('A x 7 9 7 9 7'));
  // every form as an open chord
  for (const [s, grip] of [
    ['Asus4', 'A x 0 2 2 3 0'],
    ['Csus4', 'C x 3 3 0 1 x'],
    ['Gsus4', 'G 3 x 0 0 1 3'],
    ['Dsus4', 'D x x 0 2 3 3'],
    ['Esus2', 'E 0 2 4 4 0 0'],
    ['Asus2', 'A x 0 2 2 0 0'],
    ['Csus2', 'C x 3 0 0 1 x'],
    ['Gsus2', 'G 3 0 0 0 3 3'],
    ['Dsus2', 'D x x 0 2 3 0'],
  ])
    assert.ok(v(s).includes(grip), s + ' ' + grip);
  const NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  for (const [q, ivs] of [
    ['sus4', [0, 5, 7]],
    ['sus2', [0, 2, 7]],
  ])
    NAMES.forEach((name, root) => {
      const all = F.cagedVoicings(chord(name + q));
      for (const x of all) {
        const at = name + q + ' ' + x.shape + ' ' + tab(x),
          fr = x.n.map(n => n[1]),
          low = x.n.reduce((a, b) => (a[0] > b[0] ? a : b));
        assert.ok(Math.min(...fr) >= 0 && Math.max(...fr) <= 22, at);
        assert.equal(new Set(x.n.map(n => n[0])).size, x.n.length, 'one note per string: ' + at);
        assert.deepEqual(
          [...new Set(x.n.map(([s, f]) => (OPEN[s] + f - root + 120) % 12))].sort((a, b) => a - b),
          ivs,
          at,
        );
        assert.equal((OPEN[low[0]] + low[1]) % 12, root, 'the root is the lowest note: ' + at);
        const held = fr.filter(f => f > 0);
        assert.ok(Math.max(...held) - Math.min(...held) <= 3, 'within four frets: ' + at);
      }
      // each form in every key and octave from the nut to fret 22, except the E form of sus2: open only (024400)
      for (const [shape, r, top] of [
        ['E', 4, q === 'sus4' ? 2 : 4],
        ['A', 9, q === 'sus4' ? 3 : 2],
        ['C', 0, 3],
        ['G', 7, 3],
        ['D', 2, 3],
      ]) {
        // prettier-ignore
        const o = (root - r + 12) % 12,
          open = shape === 'E' && q === 'sus2',
          want = open ? (o === 0 ? [0] : []) : [o, o + 12].filter(x => x + top <= 22);
        assert.deepEqual(
          all.filter(x => x.shape === shape).map(x => Math.min(...x.n.map(n => n[1]))),
          want,
          name + q + ' ' + shape,
        );
      }
    });
  // the other chords keep the forms they had
  for (const [s, n] of [
    ['Bm7b5', 4],
    ['Bbdim7', 4],
    ['E7', 4],
    ['Cmaj7', 4],
  ])
    // prettier-ignore
    assert.equal(F.cagedVoicings(chord(s)).length, n, s);
  // still without forms
  for (const s of ['E7sus4', 'Caug', 'Cdim', 'C6', 'Cm6', 'C9', 'Cadd9', 'C5'])
    assert.deepEqual(F.cagedVoicings(chord(s)), [], s);
});

test('triad voicings: root, 3rd and 5th once each on three adjacent strings', () => {
  const v = (s, set) => F.triadVoicings(chord(s), set).map(x => voice(x.n));
  assert.deepEqual(v('C', 0).slice(0, 3), ['G0 B1 e0', 'G5 B5 e3', 'G9 B8 e8']);
  assert.ok(v('Dm7', 1).includes('D3 G2 B3'), 'the 7th is left out');
  for (let set = 0; set < 4; set++)
    for (const x of F.triadVoicings(chord('Ebm'), set)) {
      assert.equal(new Set(x.n.map(([s, f]) => (OPEN[s] + f) % 12)).size, 3);
      assert.deepEqual(
        x.n.map(n => n[0]),
        [set, set + 1, set + 2],
      );
    }
  assert.deepEqual(F.triadVoicings(chord('E5'), 0), [], 'a power chord has no triad');
});

test('progression voicings: every one across the neck, inside the box when it is on', () => {
  const ev = F.parseChart('Dm7 | G7 | Cmaj7', 4).events;
  // box off: every CAGED shape of each chord, all along the neck
  const cv = F.progVoicings(ev, { pvoice: 'caged' }, null);
  ev.forEach(({ c }, i) =>
    assert.deepEqual(
      cv[i],
      F.cagedVoicings(c).flatMap(x => x.n),
    ),
  );
  // box on (C major, A shape, frets 2 to 5): the CAGED shapes that fit whole in the box only; a chord with none shows
  // its tones there, never a shape outside
  const abox = F.cagedWindows(0, 'maj').find(w => w.shape === 'A' && w.lo === 2);
  const ab = F.progVoicings(ev, { pvoice: 'caged' }, abox);
  assert.deepEqual(ab.slice(1).map(voice), ['E3 A5 D3 G4 B3 e3', 'A3 D5 G4 B5 e3']);
  assert.deepEqual(ab[0], F.tonesIn(ev[0].c, 2, 5), 'no Dm7 shape fits frets 2 to 5');
  assert.deepEqual(F.progVoicings(ev, { pvoice: 'all' }, null), [null, null, null], 'all chord tones: no voicing');
  // box on (C major, G shape, frets 5 to 8): every chord as far as it can inside the box
  const box = F.cagedWindows(0, 'maj').find(w => w.shape === 'G' && w.lo === 5);
  const tv = F.progVoicings(ev, { pvoice: 'triad', pset: 0 }, box),
    out = n => n.filter(([, f]) => f < 5 || f > 8).length;
  assert.deepEqual(tv.map(out), [0, 0, 0], 'nothing outside the box');
  assert.deepEqual(tv.slice(0, 2).map(voice), ['G7 B6 e5', 'G7 B8 e7']);
  assert.deepEqual(tv[2], F.tonesIn(ev[2].c, 5, 8), 'Cmaj7 has no triad on strings 1-3 inside frets 5 to 8');
  // triads with the box off: every triad on the string set, all along the neck
  const all = F.progVoicings(ev, { pvoice: 'triad', pset: 0 }, null);
  assert.equal(all[0].length, 3 * F.triadVoicings(chord('Dm7'), 0).length);
  assert.ok(
    F.triadVoicings(chord('Dm7'), 0).every(x => x.n.every(n => all[0].some(m => m[0] === n[0] && m[1] === n[1]))),
  );
  // a chord with no CAGED shape shows all its tones: across the neck, or inside the box
  assert.deepEqual(
    F.progVoicings(F.parseChart('C6', 4).events, { pvoice: 'caged' }, null)[0],
    F.tonesIn(chord('C6'), 0, 22),
  );
  assert.deepEqual(
    F.progVoicings(F.parseChart('C6', 4).events, { pvoice: 'caged' }, box)[0],
    F.tonesIn(chord('C6'), 5, 8),
  );
  // each form whole, for its outline: the Dm7 forms with their letters, the box-on pick, none for All or C6
  assert.deepEqual(
    F.chordVoicings(chord('Dm7'), { pvoice: 'caged' }, null).map(x => x.shape),
    F.cagedVoicings(chord('Dm7')).map(x => x.shape),
  );
  assert.deepEqual(
    F.chordVoicings(chord('G7'), { pvoice: 'caged' }, abox).map(x => x.shape),
    ['E'],
  );
  assert.equal(F.chordVoicings(chord('Dm7'), { pvoice: 'all' }, null), null);
  assert.equal(F.chordVoicings(chord('C6'), { pvoice: 'caged' }, null), null);
});

test('two boxes: a shape fits whole in one of them, never pieced together; why a chord has no shape', () => {
  const S = { t: 9, sc: 'min', pvoice: 'caged' },
    m = F.model(S),
    W = F.cagedWindows(9, 'min'),
    two = (i, j) => F.dualSel(S, m, W[i], W[j]),
    one = i => F.boxSel(S, m, W[i]),
    names = (c, b) => (F.chordVoicings(chord(c), S, b) || []).map(x => x.shape + Math.min(...x.n.map(n => n[1])));
  // every shape in a pair is in one of its boxes, and every one of either box is there, once
  for (const c of ['Bm7b5', 'E7', 'Am7', 'Cmaj7', 'Fmaj7', 'A#dim7', 'Am', 'G'])
    for (let i = 0; i < W.length - 1; i++)
      assert.deepEqual(
        names(c, two(i, i + 1)).sort(),
        [...new Set([...names(c, one(i)), ...names(c, one(i + 1))])].sort(),
        c + ' ' + i,
      );
  // the C triad G9 B8 e8 has one note in the box 9-13 and two in the box 5-8: in the pair, but whole in neither
  const T = { ...S, pvoice: 'triad', pset: 0 },
    p = two(2, 4);
  assert.ok(F.inBoxAt(p, 2, 9) && F.inBoxAt(p, 1, 8) && F.inBoxAt(p, 0, 8));
  assert.ok(!(F.chordVoicings(chord('C'), T, p) || []).some(x => voice(x.n) === 'G9 B8 e8'));
  // the reason: no shape of the kind, none that fits, no tone either; '' when there is one or none was asked for
  assert.equal(F.shapeGap(chord('Cmaj7'), S, one(2)), 'fit');
  assert.equal(F.shapeGap(chord('Cmaj7'), S, one(1)), '');
  assert.equal(F.shapeGap(chord('C6'), S, one(2)), 'none');
  assert.equal(F.shapeGap(chord('C6'), S, null), 'none');
  assert.equal(F.shapeGap(chord('E5'), T, null), 'none', 'a power chord has no triad');
  assert.equal(F.shapeGap(chord('C'), S, { lo: 23, hi: 24 }), 'empty');
  assert.equal(F.shapeGap(chord('C6'), { ...S, pvoice: 'all' }, null), '');
});

test('guide tone moves: each 3rd or 7th to the nearest guide tone of the next chord, common tones stay', () => {
  const ev = F.parseChart('Dm7 | G7 | Cmaj7', 4).events,
    shape = (c, sh, lo) => F.cagedVoicings(c).find(x => x.shape === sh && Math.min(...x.n.map(n => n[1])) === lo).n,
    v = [shape(ev[0].c, 'A', 5), shape(ev[1].c, 'E', 3), shape(ev[2].c, 'A', 3)];
  // Dm7 (x5756 5) to G7 (353433): C on the G string goes down to B; F stays (it is the 7th of G7)
  assert.deepEqual(F.guideMoves(ev[0].c, ev[1].c, v[0], v[1], false), [[2, 5, 2, 4]]);
  // G7 to Cmaj7: B stays (7th of Cmaj7), F goes down to E
  const m = F.guideMoves(ev[1].c, ev[2].c, v[1], v[2], false).map(
    ([s, f, s2, f2]) => pcName((OPEN[s] + f) % 12) + '>' + pcName((OPEN[s2] + f2) % 12),
  );
  assert.ok(
    m.every(x => x === 'F>E'),
    m.join(),
  );
  // every chord tone: moves go to the same string or an adjacent one
  const all = F.tonesIn(ev[0].c, 0, 22),
    nx = F.tonesIn(ev[1].c, 0, 22);
  for (const [s, , s2] of F.guideMoves(ev[0].c, ev[1].c, all, nx, true)) assert.ok(Math.abs(s - s2) <= 1);
  // a target on the adjacent string counts when the same string has none: C on the G string, fret 5, to B on the
  // B string, fret 0, when only that B is offered
  assert.deepEqual(F.guideMoves(ev[0].c, ev[1].c, [[2, 5]], [[1, 0]], true), [[2, 5, 1, 0]]);
  assert.deepEqual(
    F.guideMoves(ev[0].c, ev[1].c, [[2, 5]], [[4, 14]], true),
    [],
    'C on the G string to B on the A string, two strings away: no',
  );
});

test('MusicXML export: pitches spelled as in the scale, key signatures, bars of eighth notes, slides', () => {
  const m = F.model(st({ t: 8, sc: 'hmin' })); // G# harmonic minor: F double sharp
  assert.deepEqual(xmlPitch(55, m), { step: 'F', alter: 2, octave: 3 });
  assert.deepEqual(xmlPitch(40, F.model(st({ t: 0, sc: 'maj' }))), { step: 'E', alter: 0, octave: 2 });
  assert.deepEqual(xmlPitch(59, F.model(st({ t: 6, sc: 'maj' }))), { step: 'B', alter: 0, octave: 3 });
  assert.deepEqual(
    xmlPitch(60, F.model(st({ t: 1, sc: 'hmin' }))),
    { step: 'B', alter: 1, octave: 3 },
    'C# harmonic minor: B#3',
  );
  assert.deepEqual(
    xmlPitch(59, F.model(st({ t: 3, sc: 'min' }))),
    { step: 'C', alter: -1, octave: 4 },
    'Eb minor: Cb4',
  );
  assert.equal(keyFifths(9, 'maj'), 3);
  assert.equal(keyFifths(5, 'maj'), -1);
  assert.equal(keyFifths(9, 'min'), 0);
  assert.equal(keyFifths(9, 'hmin'), 0, 'harmonic minor keeps the natural minor key signature');
  assert.equal(keyFifths(4, 'mpent'), 1, 'E minor pentatonic: the E minor key');
  for (const sc of Object.keys(F.SC))
    for (const rdir of ['up', 'down']) {
      const s = st({ t: 9, sc, rdir, bpm: 96 }),
        mm = F.model(s),
        path = F.runPath(s, mm),
        xml = musicXML(path, s, mm, { title: 'A & B <run>' });
      const notes = [...xml.matchAll(/<string>(\d)<\/string><fret>(\d+)<\/fret>/g)].map(x => [x[1] - 1, +x[2]]);
      const want = [];
      for (let i = 0; i < path.length; i += 8) {
        const bar = path.slice(i, i + 8).map(n => [n[0], n[1]]);
        want.push(...bar, ...bar); // each bar: the notes, then the same notes on the TAB staff
      }
      assert.deepEqual(notes, want);
      assert.equal((xml.match(/<measure /g) || []).length, Math.ceil(path.length / 8));
      assert.ok(xml.includes('<work-title>A &amp; B &lt;run&gt;</work-title>'));
      assert.ok(xml.includes('<sound tempo="96"/>'));
      // every bar holds 8 eighths on each staff
      for (const bar of xml.split('<backup>').slice(0, -1)) {
        const last = bar.slice(bar.lastIndexOf('<measure '));
        const d = [...last.matchAll(/<duration>(\d+)<\/duration>/g)].reduce((a, x) => a + +x[1], 0);
        assert.equal(d, 8);
      }
      const slides = path.filter((n, i) => i > 0 && n[2] && path[i - 1][0] === n[0]).length;
      assert.equal((xml.match(/<slide type="start"/g) || []).length, slides * 2);
    }
});

test('arpeggios go up from the root to the octave and back down, in eighth notes', () => {
  const arp = (c, n = 8) => F.arpNotes(F.parseChord(c), n).map(m => NM[m % 12] + (Math.floor(m / 12) - 1));
  assert.deepEqual(arp('A'), ['A2', 'C#3', 'E3', 'A3', 'E3', 'C#3', 'A2', 'C#3']);
  assert.deepEqual(arp('C'), ['C3', 'E3', 'G3', 'C4', 'G3', 'E3', 'C3', 'E3']);
  // a seventh chord: R 3 5 7 8 7 5 3
  assert.deepEqual(arp('G7'), ['G2', 'B2', 'D3', 'F3', 'G3', 'F3', 'D3', 'B2']);
  // the root sits in the bass octave, E2 to D#3
  assert.deepEqual(arp('E', 4), ['E2', 'G#2', 'B2', 'E3']);
  assert.deepEqual(arp('D#m', 1), ['D#3']);
  // a slash chord's bass starts each pass, below the root
  assert.deepEqual(arp('C/E', 8), ['E2', 'C3', 'E3', 'G3', 'C4', 'G3', 'E3', 'C3']);
  assert.deepEqual(arp('Am/G', 5), ['G2', 'A2', 'C3', 'E3', 'A3']);
  // two beats: four notes
  assert.equal(F.arpNotes(F.parseChord('Dm'), 4).length, 4);
});

// ---- Both directions (Diagonal run): the way up, then back down in its own fingering ----
// The reference case of Maciej's brief (17 Dec 2026): A minor pentatonic, up "Next string", down "Root + 1",
// from A on string 6 fret 5. Pairs are [string number, fret], string 6 = low E.
// prettier-ignore
const DUAL_FIX = {
  up: [[6, 5], [6, 8], [5, 5], [5, 7], [4, 5], [4, 7], [3, 5], [3, 7], [3, 9], [2, 8], [2, 10], [1, 8], [1, 10], [1, 12], [1, 15], [1, 17]],
  down: [[1, 17], [1, 15], [1, 12], [2, 15], [2, 13], [3, 14], [3, 12], [4, 14], [4, 12], [4, 10], [5, 12], [5, 10], [6, 12], [6, 10], [6, 8], [6, 5]],
};
const dualSt = o => st(Object.assign({ sc: 'mpent', rdir: 'both', b3: 'next', b3dn: 'next', start: 0 }, o));
const num = p => p.map(n => [n[0] + 1, n[1]]);
const edgeKey = (a, b) => [a[0] + '-' + a[1], b[0] + '-' + b[1]].sort().join('_');
test('Both: the reference run goes up on Next string and comes back on Root + 1, to the very same notes', () => {
  const s = dualSt(),
    m = F.model(s),
    D = F.dualRun(s, m);
  assert.equal(D.ok, true);
  assert.equal(D.same, false);
  assert.deepEqual(num(D.up), DUAL_FIX.up);
  assert.deepEqual(num(D.down), DUAL_FIX.down);
  const pu = D.up.map(n => OPEN[n[0]] + n[1]),
    pd = D.down.map(n => OPEN[n[0]] + n[1]);
  // A2 C3 D3 E3 G3 A3 C4 D4 E4 G4 A4 C5 D5 E5 G5 A5, and the same pitches back, octaves included
  assert.deepEqual(pu, [45, 48, 50, 52, 55, 57, 60, 62, 64, 67, 69, 72, 74, 76, 79, 81]);
  assert.deepEqual(pd, pu.slice().reverse());
  // the ends, by pitch and by place: A2 on string 6 fret 5, A5 on string 1 fret 17
  assert.deepEqual([D.up[0][0], D.up[0][1], pu[0]], [5, 5, 45]);
  assert.deepEqual([D.down[15][0], D.down[15][1], pd[15]], [5, 5, 45]);
  assert.deepEqual([D.up[15][0], D.up[15][1], D.down[0][0], D.down[0][1], pu[15]], [0, 17, 0, 17, 81]);
  // 27 notes on the neck, 5 of them in both runs
  const k = n => n[0] + '-' + n[1],
    U = new Set(D.up.map(k)),
    all = new Set(D.up.concat(D.down).map(k));
  assert.equal(all.size, 27);
  assert.deepEqual(
    D.down.filter(n => U.has(k(n))).map(n => [n[0] + 1, n[1]]),
    [
      [1, 17],
      [1, 15],
      [1, 12],
      [6, 8],
      [6, 5],
    ],
  );
  // three moves both runs make, each with its own slide: low E 5-8, high e 12-15, high e 15-17
  const ed = L => new Map(L.slice(1).map((b, i) => [edgeKey(L[i], b), !!b[2]])),
    EU = ed(D.up),
    ED = ed(D.down),
    both = [...EU.keys()].filter(x => ED.has(x)).sort();
  assert.deepEqual(both, ['0-12_0-15', '0-15_0-17', '5-5_5-8']);
  assert.deepEqual(
    both.map(x => [EU.get(x), ED.get(x)]),
    [
      [true, true], // e 12-15: a slide both ways
      [true, false], // e 15-17: slide up, plain down
      [false, true], // E 5-8: plain up, slide down
    ],
  );
  // the other slides: D 5->7 and B 8->10 going up, D 12->10 going down (each on the note slid into)
  const slides = L => L.filter(n => n[2]).map(n => [n[0] + 1, n[1]]);
  assert.deepEqual(slides(D.up), [
    [4, 7],
    [2, 10],
    [1, 15],
    [1, 17],
  ]);
  assert.deepEqual(slides(D.down), [
    [1, 12],
    [4, 10],
    [6, 5],
  ]);
  // at the top: the way up came from high e 10, the way down goes on from high e 12 to B 15
  assert.deepEqual(num([D.up[12], D.down[3]]), [
    [1, 10],
    [2, 15],
  ]);
});
test('Both: one pass plays 31 notes (the turn once); a loop plays the low note once at each join', () => {
  const s = dualSt(),
    m = F.model(s),
    q = F.seqFor(s, m);
  assert.equal(q.length, 31);
  assert.deepEqual(num(q.slice(14, 18)), [
    [1, 15],
    [1, 17],
    [1, 15],
    [1, 12],
  ]);
  // the page's loop restarts after the first note when the sequence ends on it: 31 + 30 for two passes
  const P = n => OPEN[n[0]] + n[1];
  assert.equal(P(q[0]), P(q[30]));
  assert.equal(q.length + (q.length - 1), 61);
  // the slide into each note stays with the note it leads to, also at the join
  assert.equal(q[16][2], false); // A -> G, plain going down
  assert.equal(q[30][2], true); // C -> A on low E, a slide home
});
test('Both: each way keeps its own fingering; the down strategy follows b3 until it is chosen', () => {
  const s = dualSt(),
    m = F.model(s),
    a = F.dualRun(s, m),
    b = F.dualRun(Object.assign({}, s, { b3dn: 'root' }), m);
  assert.equal(b.ok, true);
  assert.deepEqual(plain(b.up), plain(a.up), 'changing the way down leaves the way up untouched');
  assert.notDeepEqual(plain(b.down), plain(a.down));
  assert.deepEqual(b.down[0].slice(0, 2), a.down[0].slice(0, 2), 'same turn');
  assert.deepEqual(b.down[b.down.length - 1].slice(0, 2), a.down[a.down.length - 1].slice(0, 2), 'same end');
  // Up and Down alone play each way on its own
  assert.deepEqual(plain(F.runPath(Object.assign({}, s, { rdir: 'up' }), m)), plain(a.up));
  const so = F.startOpts(Object.assign({}, s, { rdir: 'down' })),
    i = so.findIndex(o => o[0] === 0 && o[1] === 17);
  assert.deepEqual(plain(F.runPath(Object.assign({}, s, { rdir: 'down', start: i }), m)), plain(a.down));
  // never chosen: the way down uses b3, as before the two were kept apart
  assert.equal(F.legSt(st({ b3: 'next' }), 'down').b3, 'next');
  assert.equal(F.legSt(st({ b3: 'next', b3dn: 'root' }), 'down').b3, 'root');
  assert.equal(F.legSt(st({ b3: 'next', b3dn: 'root' }), 'up').b3, 'next');
  // first time in Both from this run: the return that repeats the fewest notes of the way up is Root + 1
  assert.equal(F.suggestReturn(Object.assign({}, s, { b3dn: null }), m), 'next');
});
test('Both: every scale, tonic, style and start has a way back to the starting note, with no jump', () => {
  let same = 0;
  for (const sc of Object.keys(F.SC))
    for (const rstyle of ['oct', 'free'])
      for (let t = 0; t < 12; t++)
        for (const b3 of ['root', 'next'])
          for (const b3dn of ['root', 'next'])
            for (const nps of rstyle === 'free' ? ['auto', '3', '4'] : ['auto']) {
              const s = st({ t, sc, rstyle, b3, b3dn, nps, rdir: 'both' }),
                m = F.model(s);
              F.startOpts(s).forEach((_, start) => {
                s.start = start;
                const D = F.dualRun(s, m);
                assert.ok(D.ok, JSON.stringify(s));
                const P = n => OPEN[n[0]] + n[1];
                assert.deepEqual(D.down.map(P), D.up.map(P).reverse());
                if (D.same) same++;
              });
            }
  assert.ok(same > 0, 'some runs are the same notes both ways');
});
test('Both: a run that is the same notes both ways says so', () => {
  // Free, three notes per string, C major from string 6 fret 8: the same notes back (the slides differ)
  const s = dualSt({ t: 0, sc: 'maj', rstyle: 'free', nps: '3' }),
    D = F.dualRun(s, F.model(s));
  assert.equal(D.ok, true);
  assert.equal(D.same, true);
  assert.deepEqual(plain(D.down.map(n => n.slice(0, 2))), plain(D.up.map(n => n.slice(0, 2)).reverse()));
});

// ---------- One box (boxSel) ----------
test('box: the notes of the shape, and what counts as inside it (C♯ of A7 on string 3 fret 6 is inside, not a scale note)', () => {
  const amp = st({ t: 9, sc: 'mpent', view: 'map', mbox: true }),
    m = F.model(amp),
    E = F.cagedWindows(9, 'mpent').find(w => w.shape === 'E' && w.lo === 5),
    b = F.boxSel(amp, m, E);
  assert.equal(b.notes.length, 12);
  assert.deepEqual(plain(b.notes), plain(F.boxNotes(amp, m, E)));
  assert.deepEqual([b.lo, b.hi], [5, 8]);
  for (let s = 0; s < 6; s++) for (let f = 0; f <= F.FMAX; f++) assert.equal(F.inBoxAt(b, s, f), F.inBoxAt(E, s, f));
  const a7 = F.parseChord('A7');
  assert.ok(F.tonesInBox(a7, b).some(([s, f]) => s === 2 && f === 6));
  assert.ok(!b.notes.some(([s, f]) => s === 2 && f === 6));
});

// ---------- Two boxes (Add box, 18 Dec 2026) ----------
const keyOf = n => SN[n[0]] + n[1];
const keys = N => N.map(keyOf).sort();
const ampS = o => Object.assign({ t: 9, sc: 'mpent', view: 'map', mbox: true, dir: 'up', cg: 2, cgd: 0 }, o);

test('two boxes: the reference pair E (5-8) + D (7-10) in A minor pentatonic, either way round', () => {
  const s = ampS(),
    m = F.model(s),
    W = F.cagedWindows(9, 'mpent');
  assert.equal(W[2].shape + W[2].lo + '-' + W[2].hi, 'E5-8');
  assert.equal(W[3].shape + W[3].lo + '-' + W[3].hi, 'D7-10');
  const d = F.dualSel(s, m, W[2], W[3]),
    r = F.dualSel(s, m, W[3], W[2]);
  assert.equal(d.a.notes.length, 12);
  assert.equal(d.b.notes.length, 12);
  assert.equal(d.notes.length, 18);
  assert.deepEqual(keys(d.shared), ['A7', 'B8', 'D7', 'E8', 'G7', 'e8'].sort());
  assert.deepEqual(keys(d.only[0]), ['A5', 'B5', 'D5', 'E5', 'G5', 'e5'].sort());
  assert.deepEqual(keys(d.only[1]), ['A10', 'B10', 'D10', 'E10', 'G9', 'e10'].sort());
  // D-string fret 7 is a root and a shared position; G9 and B5 sound the same E and both stay
  assert.equal(m.deg[(OPEN[3] + 7) % 12].role, 'root');
  assert.ok(keys(d.notes).includes('G9') && keys(d.notes).includes('B5'));
  // reversed: the roles swap, the union and the shared positions are the same
  assert.deepEqual(keys(r.notes), keys(d.notes));
  assert.deepEqual(keys(r.shared), keys(d.shared));
  assert.deepEqual(keys(r.a.notes), keys(d.b.notes));
  // each half is exactly the single box
  assert.deepEqual(plain(d.a.notes), plain(F.boxSel(s, m, W[2], 0, 0).notes));
  assert.deepEqual(plain(d.b.notes), plain(F.boxSel(s, m, W[3], 0, 0).notes));
  // the pair is read from the state: cg is the first box, cgd the distance to the second
  const p = F.boxPair(ampS({ cgd: 1 }), m);
  assert.deepEqual([p.i, p.j], [2, 3]);
  assert.deepEqual(plain(F.boxShown(ampS({ cgd: 1 }), m).shared), plain(d.shared));
  assert.deepEqual([F.boxPair(ampS({ cg: 3, cgd: -1 }), m).i, F.boxPair(ampS({ cg: 3, cgd: -1 }), m).j], [3, 2]);
});

test('two boxes: inside either box, never the gap', () => {
  const s = ampS({ cgd: 3 }),
    m = F.model(s),
    W = F.cagedWindows(9, 'mpent');
  // 1 + 4: E 5-8 and A 12-15, 24 positions, none shared, nothing between them
  assert.equal(W[5].shape + W[5].lo + '-' + W[5].hi, 'A12-15');
  const d = F.boxShown(s, m);
  assert.equal(d.notes.length, 24);
  assert.equal(d.shared.length, 0);
  assert.ok(d.notes.every(([, f]) => f <= 8 || f >= 12));
  assert.equal(F.inBoxAt(d, 2, 10), false);
  assert.equal(F.inBoxAt(d, 2, 7) && F.inBoxAt(d, 2, 14), true);
  // A7 over A minor pentatonic: C# on the G string, fret 6, is a chord tone inside the box, not a shared position
  const a7 = F.parseChord('A7');
  const pair = F.boxShown(ampS({ cgd: 1 }), m);
  assert.ok(F.tonesInBox(a7, pair).some(([s2, f]) => s2 === 2 && f === 6));
  assert.equal(pair.shared.length, 6);
  // one box again: the shape alone
  assert.equal(F.boxShown(ampS(), m).notes.length, 12);
});

test('two boxes: the distance is kept, else the nearest neighbour on that side, then the other side, else one box', () => {
  assert.equal(F.pairFix(9, 3, 2), 2);
  assert.equal(F.pairFix(9, 7, 2), 1);
  assert.equal(F.pairFix(9, 8, 2), -1);
  assert.equal(F.pairFix(9, 0, -3), 1);
  assert.equal(F.pairFix(1, 0, 1), 0);
  assert.equal(F.pairFix(9, 4, 'x'), 0);
  assert.equal(F.pairJ(9, 8, 1), null);
  assert.equal(F.pairJ(9, 0, -1), null);
});

test('two boxes: Neck map plays every position of both boxes once, string by string', () => {
  const s = ampS({ cgd: 1 }),
    m = F.model(s),
    d = F.boxShown(s, m),
    up = F.seqFor(s, m),
    pitch = n => OPEN[n[0]] + n[1];
  // every position once, string by string from the low E, low to high fret on each
  assert.equal(up.length, 18);
  assert.equal(new Set(up.map(keyOf)).size, 18);
  assert.deepEqual(plain(up), plain(d.notes));
  assert.equal(fmt(up.slice(0, 6)), 'E5 E8 E10 A5 A7 A10');
  assert.equal(up.filter(n => d.shared.some(x => keyOf(x) === keyOf(n))).length, 6);
  assert.deepEqual(plain(F.seqFor({ ...s, dir: 'down' }, m)), plain(up.slice().reverse()));
  const both = F.seqFor({ ...s, dir: 'both' }, m);
  assert.equal(both.length, 2 * up.length - 1);
  // every scale and tonic: each half of every pair is its single box
  for (const sc of Object.keys(F.SC))
    for (let t = 0; t < 12; t++) {
      const W = F.cagedWindows(t, sc),
        S = { t, sc, view: 'map', mbox: true },
        M = F.model(S);
      for (let i = 0; i + 1 < W.length; i++) {
        const p = F.dualSel(S, M, W[i], W[i + 1]);
        assert.deepEqual(plain(p.a.notes), plain(F.boxSel(S, M, W[i], 0, 0).notes));
        assert.deepEqual(plain(p.b.notes), plain(F.boxSel(S, M, W[i + 1], 0, 0).notes));
        assert.equal(p.notes.length, p.a.notes.length + p.b.notes.length - p.shared.length);
      }
    }
});

test('two boxes: Diagonal run keeps its run, and shows one box when the pair is not along the run', () => {
  const s = { t: 9, sc: 'mpent', view: 'run', rbox: true, rstyle: 'oct', rdir: 'up', b3: 'root', start: 0, cg: 2 },
    m = F.model(s),
    ok = F.boxAllowed(s, m),
    path = plain(F.runPath(s, m));
  const fit = F.boxPair({ ...s, cgd: 1 }, m);
  if (ok.includes(2) && ok.includes(3)) assert.deepEqual([fit.i, fit.j, fit.fell], [2, 3, false]);
  assert.deepEqual(plain(F.runPath({ ...s, cgd: 1 }, m)), path);
  // a pair far from the run: one box (the usual fit), and the saved pair is left as it is
  const far = { ...s, cg: F.cagedWindows(9, 'mpent').length - 2, cgd: 1 };
  if (!ok.includes(far.cg)) {
    const p = F.boxPair(far, m);
    assert.equal(p.j, null);
    assert.equal(p.fell, true);
    assert.ok(ok.includes(p.i));
  }
});

// ---------- Intervals: the neck's labels (Intervals, Both) ----------
test('ivName: intervals from their spelling; F♯ from C is ♯4, G♭ from C is ♭5', () => {
  assert.equal(F.ivName('C', 'F#'), '#4');
  assert.equal(F.ivName('C', 'Gb'), 'b5');
  assert.equal(F.ivName('C', 'C'), '1');
  assert.equal(F.ivName('C', 'G#'), '#5');
  assert.equal(F.ivName('C', 'Ab'), 'b6');
  assert.equal(F.ivName('E', 'D'), 'b7');
  assert.equal(F.ivName('A', 'G#'), '7');
  assert.equal(F.ivName('F#', 'A'), 'b3');
  assert.equal(F.ivName('G#', 'F##'), '7');
  assert.equal(F.ivName('C', 'Bbb'), 'bb7');
  assert.equal(F.prettyIv('bb7'), '𝄫7');
  assert.equal(F.prettyIv('#4'), '♯4');
});
test('ivLabel: with no spelling, the pitch-class fallback for all 12 offsets from every reference', () => {
  assert.deepEqual(F.IVFB, ['1', 'b2', '2', 'b3', '3', '4', 'b5', '5', 'b6', '6', 'b7', '7']);
  for (let t = 0; t < 12; t++) {
    // a reference chord with no formula or spelling: only its root's name
    const m = F.model({ t, sc: 'maj' }),
      ref = { rname: m.names[0] };
    for (let k = -12; k < 24; k++) {
      const pc = (((t + k) % 12) + 12) % 12;
      const got = F.ivLabel(pc, { deg: {}, names: m.names }, ref, null);
      assert.equal(got, F.IVFB[((k % 12) + 12) % 12], `offset ${k} from ${t}`);
    }
  }
});
test('ivLabel: every scale and tonic, scale tonic reference: the degrees of the scale (major benchmark)', () => {
  for (const sc of Object.keys(F.SC))
    for (let t = 0; t < 12; t++) {
      const m = F.model({ t, sc });
      m.s.idx.forEach(i => {
        const pc = (t + m.par[i]) % 12;
        assert.equal(F.ivLabel(pc, m, null, null), F.DEGN[m.s.par][i]);
        // from the chord on the tonic, a scale tone has the same interval as from the tonic
        assert.equal(F.ivLabel(pc, m, m.chords[0], m.chords[0]), F.DEGN[m.s.par][i], `${sc} ${t} ${i}`);
      });
    }
  const mp = F.model({ t: 9, sc: 'mpent' });
  assert.deepEqual(
    mp.s.idx.map(i => F.ivLabel((9 + mp.par[i]) % 12, mp, null, null)),
    ['1', 'b3', '4', '5', 'b7'],
  );
});
test('ivLabel: the Christmas Canon in A major, the fixed C in A minor, and E7 in A major', () => {
  const m = F.model({ t: 9, sc: 'maj' }),
    ch = (d, sc = 'maj', t = 9) => F.chipChord({ d, a: 0, q: 'tri', b: 4 }, t, sc),
    labs = (c, ref, mm = m) => c.pcs.map(pc => F.ivLabel(pc, mm, ref, c));
  assert.deepEqual(labs(ch(0), null), ['1', '3', '5']);
  assert.deepEqual(labs(ch(4), null), ['5', '7', '2']);
  assert.deepEqual(labs(ch(4), ch(4)), ['1', '3', '5']);
  assert.deepEqual(labs(ch(5), null), ['6', '1', '3']);
  assert.deepEqual(labs(ch(5), ch(5)), ['1', 'b3', '5']);
  // A major pentatonic: G♯ is outside the scale, still 7 from A and 3 from E
  const mp = F.model({ t: 9, sc: 'Mpent' });
  assert.deepEqual(labs(ch(4), null, mp), ['5', '7', '2']);
  assert.deepEqual(labs(ch(4), ch(4), mp), ['1', '3', '5']);
  // C (pc 0) in A natural minor over Am F C G
  const am = F.model({ t: 9, sc: 'min' });
  assert.deepEqual(
    ['Am', 'F', 'C', 'G'].map(s => F.ivLabel(0, am, F.parseChord(s), F.parseChord(s))),
    ['b3', '5', '1', '4'],
  );
  assert.equal(F.ivLabel(0, am, null, null), 'b3');
  // E7 in A major: G♯ and D are 7 and 4 from A, 3 and ♭7 from E, and both are guide tones
  const e7 = F.parseChord('E7');
  assert.deepEqual(
    [8, 2].map(pc => [F.ivLabel(pc, m, null, e7), F.ivLabel(pc, m, e7, e7)]),
    [
      ['7', '3'],
      ['4', 'b7'],
    ],
  );
  assert.deepEqual(
    F.guideTones(e7).map(g => g.pc),
    [8, 2],
  );
  // the chord's own formula: m7♭5 has ♭5, dim7 its 𝄫7, aug ♯5, a 9th reduces to 2
  const bm = F.parseChord('Bm7b5');
  assert.deepEqual(
    bm.pcs.map(pc => bm.iv[pc]),
    ['1', 'b3', 'b5', 'b7'],
  );
  assert.equal(F.parseChord('Cdim7').iv[9], 'bb7');
  assert.equal(F.parseChord('Caug').iv[8], '#5');
  assert.equal(F.parseChord('C9').iv[2], '2');
  // a slash chord's bass is measured from the harmonic root, never the other way round
  const cg = F.parseChord('C/G');
  assert.equal(F.ivLabel(7, m, cg, cg), '5');
  assert.equal(F.ivLabel(0, m, cg, cg), '1');
});
test('Play starts on the selected chip and the loop wraps to the first chord', () => {
  const p = F.chipEvents(F.chartChips('A | E | F#m D', 4, 9, 'maj'), 9, 'maj', 4);
  assert.equal(F.progFrom(p.events, 0), 0);
  assert.equal(F.progFrom(p.events, 1), 4);
  assert.equal(F.progFrom(p.events, 3), 10, 'D starts on beat 3 of bar 3');
  assert.equal(F.progFrom(p.events, 9), 0, 'no such chip: from the start');
  // from E (beat 4) in a 12-beat chart: beats 4..11, then 0.. with the loop, the end without it
  const seq = loop => Array.from({ length: 10 }, (_, b) => F.progBeat(b, 4, p.total, loop));
  assert.deepEqual(seq(true), [4, 5, 6, 7, 8, 9, 10, 11, 0, 1]);
  assert.deepEqual(seq(false), [4, 5, 6, 7, 8, 9, 10, 11, -1, -1]);
  assert.deepEqual(
    Array.from({ length: 13 }, (_, b) => F.progBeat(b, 0, 12, false)).slice(-2),
    [11, -1],
    'from the first chip, as before',
  );
});

test('share links: a progression survives the round trip; bad or newer links are refused', () => {
  const p = {
    name: 'Mój blues « été » ♯',
    chips: [
      { d: 0, a: 0, q: '7th', b: 4 },
      { d: 3, a: 0, q: 'tri', b: 2 },
      { d: 6, a: -1, q: 'm7b5', b: 4 / 3 },
      { d: 4, a: 1, q: '', b: 0.5 },
    ],
    bpb: 3,
    bpm: 132,
    t: 4,
    sc: 'min',
  };
  const code = F.shareCode(p);
  assert.match(code, /^[A-Za-z0-9_-]+$/, 'URL-safe, no padding');
  assert.deepEqual(plain(F.shareRead(code)), { p: plain(p) });
  // every built-in preset, and a long chart, stay short enough for a chat message
  for (const b of F.BUILTIN) {
    const q = { name: b.id, chips: b.chips, bpb: 4, bpm: 90, t: 0, sc: b.sc };
    assert.deepEqual(plain(F.shareRead(F.shareCode(q)).p), plain(q));
    assert.ok(F.shareCode(q).length < 600, `${b.id}: ${F.shareCode(q).length} characters`);
  }
  const enc = a => Buffer.from(JSON.stringify(a)).toString('base64url');
  const good = [1, 9, 'maj', 4, 90, [[0, 0, 'tri', 4]], ''];
  assert.equal(F.shareRead(enc(good)).p.chips.length, 1);
  assert.equal(F.shareRead(enc([1, 9, 'maj', 4, 90, [[0, 0, 'tri', 4]]])).p.name, '', 'no name');
  for (const [why, a] of [
    ['tonic out of range', [1, 12, 'maj', 4, 90, [[0, 0, 'tri', 4]], '']],
    ['unknown scale', [1, 9, 'lydian', 4, 90, [[0, 0, 'tri', 4]], '']],
    ['scale from the prototype', [1, 9, 'toString', 4, 90, [[0, 0, 'tri', 4]], '']],
    ['beats per bar', [1, 9, 'maj', 5, 90, [[0, 0, 'tri', 4]], '']],
    ['tempo', [1, 9, 'maj', 4, 900, [[0, 0, 'tri', 4]], '']],
    ['no chips', [1, 9, 'maj', 4, 90, [], '']],
    ['degree', [1, 9, 'maj', 4, 90, [[7, 0, 'tri', 4]], '']],
    ['quality', [1, 9, 'maj', 4, 90, [[0, 0, '<b>', 4]], '']],
    ['beats', [1, 9, 'maj', 4, 90, [[0, 0, 'tri', 0]], '']],
    ['name', [1, 9, 'maj', 4, 90, [[0, 0, 'tri', 4]], { x: 1 }]],
    ['not an array', { v: 1 }],
    ['version 0', [0, 9, 'maj', 4, 90, [[0, 0, 'tri', 4]], '']],
  ])
    assert.deepEqual(F.shareRead(enc(a)), { err: 'e_share' }, why);
  assert.deepEqual(F.shareRead(enc([2, 9, 'maj', 4, 90, [], ''])), { err: 'e_share_new' });
  for (const junk of ['', 'zz', '%%%', '!!!!', enc('hello')]) assert.deepEqual(F.shareRead(junk), { err: 'e_share' });
});

test('presetModified: chords, beats per bar and tempo count; the practised scale does not; the key of a saved one does', () => {
  const b = F.BUILTIN.find(x => x.id === 'iiVI');
  const base = { psel: 'b:iiVI', pbase: { id: 'b:iiVI', bpb: 4, bpm: 90 }, presets: [] };
  const s = Object.assign({}, base, { t: 9, sc: 'maj', csc: 'maj', bpb: 4, pbpm: 90, chips: b.chips });
  assert.equal(F.presetModified(s), false);
  assert.equal(F.presetModified(Object.assign({}, s, { t: 2 })), false, 'transposed');
  assert.equal(F.presetModified(Object.assign({}, s, { sc: 'mpent' })), false, 'practised scale');
  assert.equal(F.presetModified(Object.assign({}, s, { csc: 'min' })), true, 'reharmonised');
  const same = s.chips.map((c, i) => (i ? c : { ...c, q: 'm7' }));
  assert.equal(F.presetModified(Object.assign({}, s, { chips: same })), false, 'the same Bm7, written out');
  assert.equal(F.presetModified(Object.assign({}, s, { bpb: 3 })), true, 'beats per bar');
  assert.equal(F.presetModified(Object.assign({}, s, { pbpm: 100 })), true, 'tempo');
  const moved = s.chips.slice().reverse();
  assert.equal(F.presetModified(Object.assign({}, s, { chips: moved })), true, 'moved');
  const timed = s.chips.map((c, i) => (i ? c : Object.assign({}, c, { b: 2 })));
  assert.equal(F.presetModified(Object.assign({}, s, { chips: timed })), true, 're-timed');
  assert.equal(F.presetModified(Object.assign({}, s, { chips: s.chips.slice(1) })), true, 'removed');
  assert.equal(F.presetModified(Object.assign({}, s, { chips: s.chips.map(c => Object.assign({}, c)) })), false);
  // a saved preset is compared with itself
  const p = { name: 'X', chips: s.chips, bpb: 4, bpm: 90, t: 7, sc: 'maj' };
  const m = { psel: 0, presets: [p], t: 7, sc: 'min', csc: 'maj', bpb: 4, pbpm: 90, chips: p.chips.slice() };
  assert.equal(F.presetModified(m), false);
  assert.equal(F.presetModified(Object.assign({}, m, { pbpm: 91 })), true);
  assert.equal(F.presetModified(Object.assign({}, m, { t: 0 })), true, 'its key');
  assert.equal(F.presetModified(Object.assign({}, m, { psel: null })), false, 'no preset');
  // empty: only its key, beats per bar and tempo to compare
  const e = Object.assign({}, m, { chips: [], presets: [{ ...p, chips: [] }] });
  assert.equal(F.presetModified(e), false);
  assert.equal(F.presetModified({ ...e, csc: 'min' }), true);
  assert.equal(F.presetModified({ ...e, chips: p.chips }), true);
});

test('names: compared whatever their case, spaces and accents’ encoding; a free name counts up', () => {
  assert.equal(F.nameKey('  Été  BLUES '), F.nameKey('E\u0301te\u0301 blues'));
  assert.notEqual(F.nameKey('Ete blues'), F.nameKey('Été blues'));
  const taken = ['Blues', 'Blues (2)'].map(F.nameKey);
  assert.equal(F.freeName('Waltz', taken), 'Waltz');
  assert.equal(F.freeName('blues', taken), 'blues (3)');
  assert.equal(F.freeName('Blues (2)', taken), 'Blues (3)');
});

// ---------- The progression's timeline (Practice strip, playback cursor) ----------
import { ACCEPT_CHART, CANON_CHART } from './fixtures.mjs';
const acceptTl = () => {
  const chips = F.chartChips(ACCEPT_CHART, 4, 9, 'min');
  return F.timeline(F.chipEvents(chips, 9, 'min', 4), 4);
};

test('timeline: the acceptance chart is 16 events in 16 bars, exactly 64 beats', () => {
  const tl = acceptTl(),
    typed = F.timeline(F.parseChart(ACCEPT_CHART, 4), 4);
  for (const t of [tl, typed]) {
    assert.equal(t.total, 64);
    assert.equal(t.bars, 16);
    assert.equal(t.events.length, 16);
    assert.equal(t.events.at(-1).end, 64);
  }
  assert.deepEqual(
    tl.events.map(e => e.sym),
    [
      'Bm7♭5',
      'E7',
      'Am7',
      'Dm7',
      'G7',
      'Cmaj7',
      'Fmaj7',
      'Bm7♭5',
      'E7',
      'Am7',
      'A7',
      'Dm7',
      'Esus4',
      'E7',
      'Am7',
      'B♭°7',
    ],
  );
  assert.deepEqual(
    tl.events.map(e => e.id),
    tl.events.map((e, k) => k),
    'each occurrence keeps its own id, repeats included',
  );
  // The chart as typed keeps A♯dim7; a chip names its root from the scale degree (♭ii), so it reads B♭°7.
  assert.equal(typed.events[15].sym, 'A♯dim7');
  assert.equal(tl.events[15].rn, '♭ii°7');
});

test('timeline: bars 3-4 are one eight-beat Am7, then Dm7 at bar 5', () => {
  const tl = acceptTl();
  for (let pos = 8; pos < 16; pos++) {
    const a = F.tlAt(tl, pos);
    assert.equal(a.k, 2, 'beat ' + pos);
    assert.equal(a.ev.sym, 'Am7');
    assert.equal(a.bar, 3 + Math.floor((pos - 8) / 4));
    assert.equal(a.beat, ((pos - 8) % 4) + 1);
    assert.equal(a.held, pos >= 12, 'bar 4 holds the chord over, no new attack');
  }
  assert.equal(tl.events[2].beats, 8);
  const n = F.tlNext(tl, 2, true);
  assert.equal(n.sym, 'Dm7');
  assert.deepEqual([n.bar, n.beat], [5, 1]);
});

test('timeline: bar 8, beat 2 is event 7, Fmaj7 (F A C E), between Cmaj7 and Bm7♭5 at bar 9', () => {
  const tl = acceptTl(),
    a = F.tlAt(tl, 7 * 4 + 1);
  assert.equal(a.k + 1, 7, 'event 7, counted from 1');
  assert.equal(a.ev.sym, 'Fmaj7');
  assert.deepEqual(a.ev.notes, ['F', 'A', 'C', 'E']);
  assert.deepEqual([a.bar, a.beat], [8, 2]);
  assert.equal(F.tlPrev(tl, a.k, true).sym, 'Cmaj7');
  const n = F.tlNext(tl, a.k, true);
  assert.equal(n.sym, 'Bm7♭5');
  assert.deepEqual([n.bar, n.beat], [9, 1]);
});

test('timeline: bar 14 is Esus4 on beats 1-2 and E7 on beats 3-4; bars 15-16 a six-beat Am7 and the °7', () => {
  const tl = acceptTl(),
    bars = F.tlBars(tl);
  assert.equal(bars.length, 16);
  assert.deepEqual(
    bars[13].segs.map(s => [tl.events[s.k].sym, s.at, s.beats, s.held]),
    [
      ['Esus4', 0, 2, false],
      ['E7', 2, 2, false],
    ],
  );
  const am = tl.events[14],
    dim = tl.events[15];
  assert.deepEqual([am.sym, am.beats, am.bar, am.beat], ['Am7', 6, 15, 1]);
  assert.deepEqual([dim.beats, dim.bar, dim.beat], [2, 16, 3]);
  assert.deepEqual(
    bars[15].segs.map(s => [s.k, s.at, s.beats, s.offset, s.held]),
    [
      [14, 0, 2, 4, true],
      [15, 2, 2, 0, false],
    ],
    'bar 16: the rest of the Am7 (held over, 4 beats into it), then the °7',
  );
  assert.deepEqual(
    bars[3].segs.map(s => [s.k, s.at, s.beats, s.offset, s.held]),
    [[2, 0, 4, 4, true]],
  );
  assert.ok(bars.every(b => b.beats === 4 && b.segs.reduce((x, s) => x + s.beats, 0) === 4));
});

test('timeline: the end comes after 64 beats; only a loop goes back to Bm7♭5', () => {
  const tl = acceptTl(),
    last = tl.events.length - 1;
  assert.equal(F.tlAt(tl, 63.99).k, last);
  assert.equal(F.tlAt(tl, 64), null);
  assert.equal(F.tlAt(tl, -1), null, 'count-in: no event yet');
  assert.equal(F.tlNext(tl, last, false), null);
  assert.equal(F.tlNext(tl, last, true).sym, 'Bm7♭5');
  assert.equal(F.tlPrev(tl, 0, false), null);
  assert.equal(F.tlPrev(tl, 0, true).k, last);
});

test('timeline: the playback cursor walks the chart with no reset: one attack per event, loops after 64 beats', () => {
  const tl = acceptTl();
  // the scheduler's beats (progBeat) read through tlAt, as progShow does, twice round with loop
  const ks = Array.from({ length: 128 }, (_, b) => F.tlAt(tl, F.progBeat(b, 0, tl.total, true)).k);
  const attacks = ks.filter((k, b) => b === 0 || k !== ks[b - 1]);
  assert.equal(attacks.length, 32, 'every event starts once per pass, a held chord never again');
  assert.deepEqual(attacks.slice(0, 16), [...Array(16).keys()]);
  assert.equal(ks[64], 0, 'beat 65 is the first chord again');
  // from the selected event (Play starts on it), without loop: to the end, then nothing
  const from = F.progFrom(tl.events, 7);
  const once = Array.from({ length: 40 }, (_, b) => F.progBeat(b, from, tl.total, false));
  assert.equal(once.filter(x => x >= 0).length, 64 - 32);
  assert.equal(F.tlAt(tl, once[0]).k, 7);
});

test('timeline: Christmas Canon in A major: two E occurrences; G♯ is 3 of E and 7 in A', () => {
  const chips = F.chartChips(CANON_CHART, 4, 9, 'maj'),
    tl = F.timeline(F.chipEvents(chips, 9, 'maj', 4), 4);
  assert.equal(tl.total, 32);
  const es = tl.events.filter(e => e.sym === 'E');
  assert.deepEqual(
    es.map(e => [e.k, e.bar]),
    [
      [1, 2],
      [7, 8],
    ],
  );
  assert.notEqual(es[0].id, es[1].id);
  assert.equal(F.tlAt(tl, 4).k, 1);
  assert.equal(F.tlAt(tl, 28).k, 7);
  const m = F.model({ t: 9, sc: 'maj' }),
    gs = 8;
  assert.equal(F.ivLabel(gs, m, es[0].c, es[0].c), '3', 'from the chord root');
  assert.equal(F.ivLabel(gs, m, null, es[0].c), '7', 'from the scale tonic A');
});

test('timeline: one event, mixed and fractional beats, a short last bar, 32 bars, seeking inside an event', () => {
  const one = F.timeline(F.parseChart('Am', 4), 4);
  assert.deepEqual([one.events.length, one.total, one.bars], [1, 4, 1]);
  assert.equal(F.tlNext(one, 0, false), null);
  assert.equal(F.tlNext(one, 0, true).k, 0, 'a loop of one chord comes back to it');
  // three chords in a 4/4 bar: 4/3 beats each
  const tri = F.timeline(F.parseChart('C G Am', 4), 4);
  assert.equal(F.tlAt(tri, 4 / 3).k, 1);
  assert.equal(F.tlAt(tri, 4 / 3).beat, 2);
  assert.equal(tri.events[2].beat, 3);
  // a last bar of one beat ('G |')
  const short = F.timeline(F.parseChart('C | G |', 4), 4);
  assert.equal(short.total, 5);
  assert.equal(short.bars, 2);
  assert.deepEqual(
    F.tlBars(short).map(b => b.beats),
    [4, 1],
  );
  // 3/4 and 6/4
  const w = F.timeline(F.parseChart('C . . . . . | G', 3), 3);
  assert.deepEqual(
    F.tlBars(w).map(b => b.segs.map(s => [s.k, s.held])),
    [[[0, false]], [[0, true]], [[1, false]]],
  );
  // 32 bars
  const long = F.timeline(
    F.parseChart(Array(32).fill('C | G').join(' | ').split(' | ').slice(0, 32).join(' | '), 4),
    4,
  );
  assert.equal(long.bars, 32);
  assert.equal(long.events.length, 32);
  // seeking inside the eight-beat Am7 selects it, at its real start
  assert.deepEqual(F.tlSeek(acceptTl(), 13.5), { k: 2, start: 8, bar: 3, beat: 1 });
  assert.equal(F.timeline({ err: 'e_empty' }, 4), null);
  assert.equal(F.timeline(F.chipEvents([], 0, 'maj', 4), 4), null);
});

// ---------- Bend targets ----------
const cueAt = (o, sym, s, f, shown = null, boxed = false) => {
  const S = { t: 9, sc: 'min', view: 'prog', cg: 2, cgd: 0, ...o },
    m = F.model(S),
    hit = F.bendTargets(S, m, F.parseChord(sym), boxed ? F.boxSel(S, m) : null, shown).find(
      b => b.s === s && b.f === f,
    );
  return hit ? hit.to.map(b => `${b.d} ${b.name} ${b.fn}`).join(', ') : '';
};

test('bend targets: the distances, notes and chord functions of the brief', () => {
  // A natural minor's E shape is frets 5 to 8
  const w = F.cagedWindows(9, 'min')[2];
  assert.deepEqual([w.shape, w.lo, w.hi], ['E', 5, 8]);
  // B string 8 (G): the target G♯ is outside the scale, and frets 9 and 10 are outside the box
  assert.equal(cueAt({}, 'E7', 1, 8, null, true), '1 G# 3');
  assert.equal(cueAt({}, 'Am7', 1, 8, null, true), '2 A 1');
  assert.equal(cueAt({}, 'Am7', 2, 7), '2 E 5');
  assert.equal(cueAt({}, 'Am7', 0, 7), '1 C b3', 'B up to C crosses the octave of pitch classes');
  assert.equal(cueAt({}, 'Am7', 0, 8), '');
  assert.equal(cueAt({}, 'Amaj7', 1, 8), '1 G# 7, 2 A 1');
  assert.equal(cueAt({}, 'Esus4', 1, 8), '2 A 4', 'a sus chord has no implied third');
  assert.equal(cueAt({ sc: 'mpent' }, 'E7', 1, 8), '1 G# 3');
  const S = { t: 9, sc: 'maj', view: 'map' },
    m = F.model(S);
  assert.deepEqual(
    plain(F.bendTargets(S, m, m.chords[4], null, null).find(b => b.s === 0 && b.f === 5).to),
    [{ d: 2, pitch: 71, pc: 11, name: 'B', fn: '5' }],
    'A major, the E triad of Chords in the key',
  );
});

test('bend targets: only fretted, shown scale notes on strings 1 to 3; the pitch rule has no such limits', () => {
  const S = { t: 9, sc: 'min', view: 'prog', cg: 2, cgd: 1 },
    m = F.model(S),
    c = F.parseChord('E7'),
    all = F.bendTargets(S, m, c, null, null);
  assert.ok(all.length > 0);
  assert.ok(all.every(b => b.s <= 2 && b.f > 0 && F.visible(S, m, b.s, b.f)));
  assert.equal(cueAt({}, 'E7', 0, 0), '', 'no open string');
  assert.deepEqual(plain(F.bendsAt(4, 10, c).map(b => b.d)), [1], 'the rule itself works on any string');
  assert.equal(F.bendsAt(1, 22, F.parseChord('Bm'))[0].pitch, 83, 'past the last fret the pitch still exists');
  // hidden notes stay hidden; two boxes give a shared position one cue
  assert.equal(cueAt({}, 'E7', 1, 8, F.tonesIn(c, 0, 22)), '');
  assert.equal(cueAt({}, 'E7', 1, 13, null, true), '', 'outside the box');
  const W = F.cagedWindows(9, 'min'),
    two = F.bendTargets(S, m, c, F.dualSel(S, m, W[2], W[3]), null).map(b => b.s + '-' + b.f);
  assert.equal(new Set(two).size, two.length);
  assert.ok(two.includes('1-8') && two.includes('1-10'));
});

test('bend targets: every bend of every chord quality lands on a chord tone with a name in both languages', () => {
  for (const q of Object.keys(F.QM))
    for (const root of ['C', 'F#', 'Bb']) {
      const c = F.buildChord(root, q, null);
      for (let s = 0; s < 6; s++)
        for (let f = 0; f <= 22; f++)
          for (const b of F.bendsAt(s, f, c)) {
            assert.equal(b.pitch, OPEN[s] + f + b.d);
            assert.equal(F.pcOf(b.name), b.pitch % 12);
            assert.ok(STR.en['fn_' + b.fn] && STR.fr['fn_' + b.fn], `${root}${q}: ${b.fn}`);
          }
    }
  assert.equal(F.bendsAt(0, 0, F.parseChord('E9')).find(b => b.d === 2).fn, '9');
  assert.equal(F.bendsAt(0, 0, F.parseChord('Esus2')).find(b => b.d === 2).fn, '2');
  const slash = F.parseChord('Am/F#');
  assert.ok(!F.bendsAt(0, 0, slash).some(b => b.pc === 6), 'a bass note outside the chord is no target');
});

// ---------- Golden bend ----------
// 'string-fret distance target function' of the winner, in A natural minor's E box (frets 5 to 8) unless o says so.
const goldAt = (a, b, o = {}, lo = 0, hi = 22) => {
  const S = { t: 9, sc: 'min', view: 'prog', cg: 2, cgd: 0, ...o },
    m = F.model(S),
    W = F.cagedWindows(S.t, S.sc),
    box = o.free ? null : S.cgd ? F.dualSel(S, m, W[S.cg], W[S.cg + S.cgd]) : F.boxSel(S, m),
    c = F.parseChord(a),
    drawn = box ? F.tonesInBox(c, box) : F.tonesIn(c, 0, 22),
    list = F.goldenBends(S, m, c, F.parseChord(b), box, drawn, !!o.only),
    w = F.goldenPick(list, box, lo, hi);
  return w ? `${w.s}-${w.f} ${w.to.d} ${w.to.name} ${w.to.fn}` : '';
};

test('golden bend: the choice, for the brief\u2019s examples', () => {
  assert.equal(goldAt('E7', 'Am7'), '0-7 1 C b3');
  assert.equal(goldAt('Am7', 'D'), '1-5 2 F# 3', 'a target outside the scale');
  assert.equal(goldAt('Am7', 'E7'), '1-8 1 G# 3');
  assert.equal(goldAt('E7', 'Am7', { cgd: 1 }), '0-7 1 C b3', 'one winner in two boxes, shared positions once');
  assert.equal(goldAt('E7', 'Am7', { only: true }), '0-7 1 C b3');
  // the same harmony, also with another bass note
  assert.equal(goldAt('Am7', 'Am7'), '');
  assert.equal(goldAt('Am', 'Am/G'), '');
  // no box: nearest to the middle of the frets in view, never outside them
  assert.equal(goldAt('E7', 'Am7', { free: true }), '1-12 1 C b3');
  assert.equal(goldAt('E7', 'Am7', { free: true }, 14, 22), '0-19 1 C b3');
  assert.equal(goldAt('E7', 'Am7', {}, 10, 22), '', 'the box is out of view');
});

test('golden bend: every winner starts on a shown note of the first chord and lands on the next one', () => {
  const Q = ['maj', 'm', '7', 'm7', 'maj7', 'm7b5', 'dim7', 'aug', 'sus4', '5', '9'].filter(q => F.QM[q]);
  assert.ok(Q.length > 5);
  const S = { t: 9, sc: 'min', view: 'prog', cg: 2, cgd: 0 },
    m = F.model(S);
  for (const q of Q)
    for (const r of Q)
      for (const [x, y] of [
        ['E', 'A'],
        ['A', 'D'],
        ['B', 'E'],
        ['A', 'F'],
      ]) {
        const a = F.buildChord(x, q, null),
          b = F.buildChord(y, r, null),
          L = F.goldenBends(S, m, a, b, null, F.tonesIn(a, 0, 22), false),
          w = F.goldenPick(L, null);
        for (const g of L) {
          assert.ok(g.s <= 2 && g.f >= 1);
          assert.ok(a.pcs.includes((OPEN[g.s] + g.f) % 12) && b.pcs.includes(g.to.pitch % 12));
          assert.ok(STR.en['fn_' + g.from.fn] && STR.fr['fn_' + g.to.fn]);
          assert.ok(w.tier <= g.tier);
        }
        assert.deepEqual(F.goldenPick([...L].reverse(), null), w, 'the order of the candidates does not matter');
      }
});

test('golden bend: when it shows', () => {
  assert.equal(F.goldenBeats(4, 90), 2);
  assert.equal(F.goldenBeats(8, 90), 2);
  assert.equal(F.goldenBeats(1, 90), 1);
  assert.ok(Math.abs(F.goldenBeats(8, 200) - 4) < 1e-9, '1.2 s at a fast tempo');
  assert.equal(F.goldenBeats(3, 240), 3);
});

// ---------- Smooth transitions ----------
const NIGHT = F.chipEvents(F.chartChips(ACCEPT_CHART, 4, 9, 'min'), 9, 'min', 4).events,
  tabs = r => r.grips.map(g => g && g.tab),
  flow = (events, s = {}, box = null) => F.smoothRoute(events, { pvoice: 'flow', ploop: true, ...s }, box);

test('smooth transitions: every grip holds every tone of its chord, one note per string, within a hand', () => {
  for (const root of ['C', 'Db', 'E', 'F#', 'A', 'Bb'])
    for (const q of [
      '',
      'm',
      'dim',
      'aug',
      'sus2',
      'sus4',
      '6',
      'm6',
      '7',
      'maj7',
      'm7',
      'm7b5',
      'dim7',
      'mmaj7',
      '7sus4',
      'add9',
    ]) {
      const c = chord(root + q),
        all = F.smoothGrips(c);
      assert.ok(all.length > 5, root + q);
      assert.equal(new Set(all.map(g => g.tab)).size, all.length);
      for (const g of all) {
        const at = root + q + ' ' + g.tab,
          held = g.n.map(n => n[1]).filter(f => f > 0);
        assert.deepEqual([...new Set(g.n.map(([s, f]) => (OPEN[s] + f) % 12))].sort(), [...c.pcs].sort(), at);
        assert.equal(new Set(g.n.map(n => n[0])).size, g.n.length, at);
        assert.ok(
          g.n.every(([, f]) => f >= 0 && f <= 22),
          at,
        );
        assert.ok(Math.max(...held) - Math.min(...held) <= 3 && g.fingers <= 4, at);
      }
    }
  for (const s of ['C9', 'C5']) assert.deepEqual(F.smoothGrips(chord(s)), [], s);
  const am7 = F.smoothGrips(chord('Am7')).map(g => g.tab);
  for (const t of ['x05555', 'xx5555', '575555', 'x02010']) assert.ok(am7.includes(t), t);
});

test('smooth transitions: the route starts on the chosen grip and keeps near it (the musical check of the brief)', () => {
  const r = flow(NIGHT, { pstart: 'xx7767' });
  assert.deepEqual(tabs(r).slice(0, 3), ['xx7767', 'xx6757', 'xx5555']);
  // no start chosen: the lowest CAGED form of the first chord; one the chord does not have counts as none
  assert.equal(tabs(flow(NIGHT))[0], 'x2323x');
  assert.deepEqual(tabs(flow(NIGHT, { pstart: 'x02010' })), tabs(flow(NIGHT)));
  // the same again, whatever was computed in between
  assert.deepEqual(tabs(flow(NIGHT, { pstart: 'xx7767' })), tabs(r));
  assert.ok(r.grips.every((g, i) => g && F.smoothGrips(NIGHT[i].c).includes(g)));
});

test('smooth transitions: the least total effort, the way back to the first chord counted with loop only', () => {
  const ev = F.parseChart('Dm7 | G7 | Cmaj7', 4).events,
    total = (G, loop) =>
      G.reduce((a, g, i) => a + (i ? F.gripMove(G[i - 1], g) + F.gripHard(g) + F.gripAway(g, G[0]) : 0), 0) +
      (loop ? F.gripMove(G[2], G[0]) : 0);
  for (const ploop of [true, false])
    for (const pstart of ['xx0211', 'x5756x', 'xx(12)(14)(13)(13)']) {
      const G = flow(ev, { ploop, pstart }).grips;
      assert.equal(G[0].tab, pstart);
      let best = Infinity;
      for (const b of F.smoothGrips(ev[1].c))
        for (const c of F.smoothGrips(ev[2].c)) best = Math.min(best, total([G[0], b, c], ploop));
      assert.ok(Math.abs(total(G, ploop) - best) < 1e-6, pstart + ' ' + ploop);
    }
});

// The changes of a looped route: the largest jump of register (average pitch, semitones), the largest move across the
// strings (their average), and how far the hand goes from its first place.
const feel = (G, from = 0) => {
  const at = (g, v) => g.n.reduce((a, [s, f]) => a + v(s, f), 0) / g.n.length,
    reg = g => at(g, (s, f) => OPEN[s] + f),
    mid = g => at(g, s => s),
    most = v => Math.max(...G.map((g, i) => (i < from ? 0 : Math.abs(v(g) - v(G[(i + 1) % G.length])))));
  return { jump: most(reg), across: most(mid), drift: Math.max(...G.map(g => Math.abs(g.pos - G[0].pos))) };
};
test('smooth transitions: no avoidable jump of register or strings, the turn included, in two keys', () => {
  const up = F.chipEvents(F.chartChips(ACCEPT_CHART, 4, 9, 'min'), 0, 'min', 4).events;
  for (const [ev, pstart] of [
    [NIGHT, ''],
    [NIGHT, 'xx7767'],
    [NIGHT, '7x776x'],
    [up, ''],
    [up, 'xx(10)(10)9(10)'],
  ])
    for (const ploop of [true, false]) {
      const r = flow(ev, { pstart, ploop }),
        m = feel(r.grips);
      if (pstart) assert.equal(r.grips[0].tab, pstart);
      if (ploop) assert.ok(m.jump <= 3.5 && m.across < 1, pstart + ' ' + JSON.stringify(m));
      if (pstart) assert.ok(m.drift <= 3, pstart + ' stays near its first grip: ' + m.drift);
    }
  // open position stays available, and the first change keeps B and D
  const [a, b] = flow(NIGHT).grips;
  assert.equal(a.pos <= 2 && b.pos <= 2, true);
  assert.equal(a.n.filter(([s, f]) => b.n.some(x => x[0] === s && x[1] === f)).length, 2);
});
test('smooth transitions: the last chord leads back to the chosen first grip, in the box too', () => {
  const grip = (c, tab) => F.smoothGrips(chord(c)).find(g => g.tab === tab),
    am = grip('Am7', 'xx5555'),
    home = grip('Bm7b5', 'xx7767'),
    way = g => F.gripMove(am, g) + F.gripHard(g) + F.gripMove(g, home);
  assert.ok(way(grip('Bbdim7', 'xx5656')) < way(grip('Bbdim7', '6756xx')));
  const st = { t: 9, sc: 'min' },
    box = F.boxSel(st, F.model(st), F.cagedWindows(9, 'min')[2]);
  for (const pstart of ['xx7767', '7877xx']) {
    const G = flow(NIGHT, { pstart }, box).grips,
      // (it was 10.3 on the way back: Esus4 has one grip in this box, on the low strings)
      m = feel(G, 12);
    assert.equal(G[0].tab, pstart, 'the chosen grip is never replaced');
    assert.ok(m.jump < 5 && m.across <= 1, pstart + ' ' + JSON.stringify(m));
  }
});
test('smooth transitions: a repeated chord keeps its grip, a chord with none is skipped, a box is respected', () => {
  const held = flow(F.parseChart('Am7 | Am7 | D7 | D7 | Am7', 4).events).grips;
  assert.equal(held[0], held[1]);
  assert.equal(held[2], held[3]);
  assert.equal(held[4], held[0], 'looped, the last chord is held into the first');
  const gap = flow(F.parseChart('C9 | Am7 | C9 | D7', 4).events);
  assert.deepEqual([gap.first, gap.grips.map(Boolean)], [1, [false, true, false, true]]);
  const st = { t: 9, sc: 'min' },
    m = F.model(st);
  for (const w of F.cagedWindows(9, 'min')) {
    const box = F.boxSel(st, m, w),
      r = flow(NIGHT, { pstart: 'xx7767' }, box);
    r.grips.forEach(
      g =>
        g &&
        assert.ok(
          g.n.every(([s, f]) => F.inBoxAt(box, s, f)),
          w.shape + ' ' + g.tab,
        ),
    );
  }
  // nowhere to play: no route, the chords show their tones, and it comes back with the box off
  const none = flow(NIGHT, {}, { lo: 23, hi: 24 });
  assert.deepEqual([none.first, none.starts, none.grips.some(Boolean)], [-1, [], false]);
  assert.equal(F.shapeGap(NIGHT[0].c, { pvoice: 'flow' }, { lo: 23, hi: 24 }), 'empty');
  assert.equal(F.shapeGap(chord('C9'), { pvoice: 'flow' }, null), 'none');
  assert.ok(flow(NIGHT).grips.every(Boolean));
  assert.deepEqual(F.smoothRoute([], { pvoice: 'flow' }, null).grips, []);
});

test('smooth transitions: the starting grip a tapped note chooses has it in the bass when one does', () => {
  const S = F.smoothGrips(NIGHT[0].c);
  assert.equal(F.startAt(S, 3, 7).tab, 'xx7767');
  assert.equal(F.startAt(S, 4, 2).tab, 'x2323x');
  assert.ok(F.startAt(S, 0, 7).n.some(([s, f]) => s === 0 && f === 7));
  assert.equal(F.startAt(S, 0, 8), null);
});
